<?php
namespace App\Modules\Billing\Http\Controllers;
use App\Http\Controllers\Controller;
use App\Modules\Billing\Models\TaxBill;
use App\Modules\Billing\Models\BillEvent;
use App\Services\ActivityLogger;
use App\Modules\Billing\Services\NotificationService;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/** Separate tax-Bill register and approval workflow, distinct from Abstract approvals. */
class TaxBillController extends Controller
{
    public function index(Request $request)
    {
        $q=TaxBill::with(['abstract.workOrder.project:id,name','abstract.workOrder.subproject:id,name','abstract.workOrder.vendor:id,name','approvals.approver:id,name'])->whereHas('abstract.workOrder.project')->orderByDesc('id');
        if($request->user()->user_type==='vendor') $q->whereHas('abstract.workOrder',fn($w)=>$w->where('vendor_id',$request->user()->vendor_id));
        if ($request->filled('status')) {
            $statuses = array_filter(array_map('trim', explode(',', (string) $request->query('status'))));
            if (count($statuses) > 1) {
                $q->whereIn('status', $statuses);
            } elseif (count($statuses) === 1) {
                $q->where('status', $statuses[0]);
            }
        }
        if($request->filled('project_id')) $q->whereHas('abstract.workOrder',fn($w)=>$w->where('project_id',$request->query('project_id')));
        if($request->filled('subproject_id')) $q->whereHas('abstract.workOrder',fn($w)=>$w->where('subproject_id',$request->query('subproject_id')));
        if($request->filled('search')) {
            $search=$request->query('search');
            $q->where(fn($bill)=>$bill->where('bill_number','like',"%{$search}%")
                ->orWhere('invoice_number','like',"%{$search}%"));
        }

        if($this->shouldPaginate($request)) {
            $countBase = TaxBill::query()->whereHas('abstract.workOrder.project');
            if($request->user()->user_type==='vendor') $countBase->whereHas('abstract.workOrder',fn($w)=>$w->where('vendor_id',$request->user()->vendor_id));
            if($request->filled('project_id')) $countBase->whereHas('abstract.workOrder',fn($w)=>$w->where('project_id',$request->query('project_id')));
            if($request->filled('subproject_id')) $countBase->whereHas('abstract.workOrder',fn($w)=>$w->where('subproject_id',$request->query('subproject_id')));
            $statusCounts = $countBase->selectRaw('status, COUNT(*) as c')->groupBy('status')->pluck('c', 'status');
            $counts = [
                'pending' => (int) ($statusCounts['in_approval'] ?? 0),
                'approved' => (int) ($statusCounts['approved'] ?? 0),
                'rejected' => (int) ($statusCounts['returned_to_vendor'] ?? 0) + (int) ($statusCounts['rejected'] ?? 0),
            ];

            $page=$this->paginateQuery($request,$q);
            $page->through(fn($bill)=>$this->present($bill));

            return response()->json(array_merge($page->toArray(), ['counts' => $counts]));
        }

        return response()->json($q->get()->map(fn($b)=>$this->present($b)));
    }
    public function show(Request $request, TaxBill $taxBill)
    {
        $taxBill->load(['abstract.items.workOrderItem','abstract.invoices.documents','abstract.workOrder.project','abstract.workOrder.subproject','abstract.workOrder.vendor','approvals.approver:id,name']);
        if($request->user()->user_type==='vendor' && (int)$taxBill->abstract->workOrder->vendor_id !== (int)$request->user()->vendor_id) abort(403);
        return response()->json($this->present($taxBill, true));
    }
    public function act(Request $request, TaxBill $taxBill, NotificationService $notifications)
    {
        $data=$request->validate(['decision'=>'required|in:approve,reject','remarks'=>'nullable|string|max:500']);
        if($taxBill->status!=='in_approval') throw ValidationException::withMessages(['status'=>'This Bill is not awaiting approval.']);
        if($data['decision']==='reject' && trim($data['remarks']??'')==='') throw ValidationException::withMessages(['remarks'=>'A rejection reason is required.']);
        $actor=$request->user();
        $permission = $data['decision'] === 'approve' ? 'approve' : 'reject';
        $firstPending=$taxBill->approvals()->where('status','pending')->orderBy('level')->first();
        if(!$firstPending) throw ValidationException::withMessages(['status'=>'No pending approval level found.']);
        // Match the logged-in user's OWN assigned pending level (>= current pending level).
        // Higher-level approvers may approve directly — lower pending levels are automatically marked "skipped".
        // Admins are NOT substituted into a lower level they are not assigned to.
        $approval = $taxBill->approvals()
            ->where('status', 'pending')
            ->where('approver_id', $actor->id)
            ->where('level', '>=', $firstPending->level)
            ->orderBy('level')
            ->first();
        if (!$approval) {
            $owner = $firstPending->approver?->name ?: "Level {$firstPending->level} approver";
            abort(403, "Only {$owner} (Level {$firstPending->level}) or an assigned higher-level approver can act on this Bill.");
        }
        $returnedToLevelOne=$data['decision']==='reject' && (int)$approval->level > 1;
        $returnedToVendor=$data['decision']==='reject' && (int)$approval->level === 1;
        \Illuminate\Support\Facades\DB::transaction(function()use($taxBill,$firstPending,$approval,$actor,$data,$returnedToLevelOne){
            if($data['decision']==='reject') {
                if($returnedToLevelOne) {
                    $taxBill->approvals()->update(['status'=>'pending','remarks'=>null,'acted_at'=>null]);
                    $taxBill->update(['status'=>'in_approval','current_level'=>1]);
                    $description="Tax Bill {$taxBill->bill_number} returned to Level 1 after rejection at Level {$approval->level} by {$actor->name}".(!empty($data['remarks'])?' — '.$data['remarks']:'');
                    BillEvent::create(['abstract_bill_id'=>$taxBill->abstract_bill_id,'action'=>'tax_bill_returned_to_level_one','description'=>$description,'actor_id'=>$actor->id]);
                    ActivityLogger::log('tax_bill.returned_to_level_one',$description,$taxBill,['from_level'=>$approval->level,'to_level'=>1]);
                } else {
                    $approval->update(['status'=>'rejected','remarks'=>$data['remarks']??null,'acted_at'=>now()]);
                    $taxBill->approvals()->where('status','pending')->where('id','!=',$approval->id)->update(['status'=>'skipped','remarks'=>'Skipped after rejection at level '.$approval->level,'acted_at'=>now()]);
                    $taxBill->update(['status'=>'returned_to_vendor']);
                    $taxBill->abstract()->update(['status'=>'abstract_approved']);
                    $description="Tax Bill {$taxBill->bill_number} returned to vendor after Level 1 rejection by {$actor->name}".(!empty($data['remarks'])?' — '.$data['remarks']:'');
                    BillEvent::create(['abstract_bill_id'=>$taxBill->abstract_bill_id,'action'=>'tax_bill_returned_to_vendor','description'=>$description,'actor_id'=>$actor->id]);
                    ActivityLogger::log('tax_bill.returned_to_vendor',$description,$taxBill,['level'=>1]);
                }
            } else {
                if((int)$approval->level > (int)$firstPending->level) {
                    $taxBill->approvals()->where('status','pending')->where('level','<',$approval->level)->update([
                        'status'=>'skipped',
                        'remarks'=>"Skipped by Level {$approval->level} approver {$actor->name} during emergency override.",
                        'acted_at'=>now(),
                    ]);
                }
                $approval->update(['status'=>'approved','remarks'=>$data['remarks']??null,'acted_at'=>now()]);
                $next=$taxBill->approvals()->where('status','pending')->orderBy('level')->first();
                if($next) $taxBill->update(['current_level'=>$next->level]);
                else { $taxBill->update(['status'=>'approved','current_level'=>$approval->level]); $taxBill->abstract()->update(['status'=>'approved']); }
                $description="Tax Bill {$taxBill->bill_number} approved at level {$approval->level} by {$actor->name}".(!empty($data['remarks'])?' — '.$data['remarks']:'');
                BillEvent::create(['abstract_bill_id'=>$taxBill->abstract_bill_id,'action'=>'tax_bill_approve','description'=>$description,'actor_id'=>$actor->id]);
                ActivityLogger::log('tax_bill.approve',$description,$taxBill,['level'=>$approval->level]);
            }
        });
        $taxBill = $taxBill->fresh();
        $abstract = $taxBill->abstract()->with('workOrder.project','workOrder.subproject','workOrder.vendor')->first();
        if ($returnedToLevelOne) {
            $levelOne=$taxBill->approvals()->where('level',1)->with('approver')->first();
            if($levelOne?->approver) $notifications->notifyBill($abstract,'returned_to_level_one',['user'=>$levelOne->approver,'actor'=>$actor->name,'remarks'=>$data['remarks']??'']);
        }
        elseif ($returnedToVendor) $notifications->notifyBill($abstract, 'rejected', ['actor'=>$actor->name,'remarks'=>$data['remarks']??'']);
        elseif ($taxBill->status === 'approved') $notifications->notifyBill($abstract, 'approved', ['actor'=>$actor->name]);
        else {
            $next=$taxBill->approvals()->where('status','pending')->with('approver')->orderBy('level')->first();
            if($next?->approver) $notifications->notifyBill($abstract, 'approved_level', ['user'=>$next->approver,'actor'=>$actor->name,'next_approver'=>$next->approver->name]);
        }
        return $this->show($request,$taxBill);
    }
    private function present(TaxBill $b, bool $includeItems = false): array
    {
        $a=$b->abstract; $wo=$a?->workOrder;
        $invoices=$a?->relationLoaded('invoices') ? $a->invoices : collect();
        $invoice=$invoices->firstWhere('invoice_number',$b->invoice_number);
        $documents=$invoice?->relationLoaded('documents') ? $invoice->documents : collect();
        $currentApproval=$b->status==='in_approval' ? $b->approvals->firstWhere('status','pending') : null;
        $user=auth()->user();
        // Match only the logged-in user's OWN assigned pending level (>= current pending level).
        // Shows their true level (e.g. L2 or L3) — never impersonating L1.
        $actionApproval = $currentApproval && $user
            ? $b->approvals->first(fn($approval) => $approval->status === 'pending' && (int)$approval->approver_id === (int)$user->id && (int)$approval->level >= (int)$currentApproval->level)
            : null;
        $canAct = (bool) $actionApproval;
        $canApprove = $canAct;
        $canReject = $canAct;
        $isOwningVendor = $user && $user->user_type === 'vendor' && $wo && (int) $wo->vendor_id === (int) $user->vendor_id;
        $canObserve = $user && ($user->isAdmin() || $user->hasPermission('bills', 'observe') || $isOwningVendor);
        $hasPayments = (bool) ($a && $a->payments()->exists());
        $hasDebit = (bool) ($a && (float) ($a->debit_amount ?? 0) > 0);
        $canDebitStage = (bool) ($user && $a && ! $hasPayments && in_array($b->status, ['in_approval', 'approved']));
        $canDebitCreate = $canDebitStage && (
            $user->isAdmin()
            || $user->hasPermission('tax_bills', 'debit_create')
            || $user->hasPermission('bills', 'debit')
            || ($b->status === 'approved' && $user->hasPermission('payments', 'create'))
        );
        $canDebitEdit = $canDebitStage && (
            $user->isAdmin()
            || $user->hasPermission('tax_bills', 'debit_edit')
            || $user->hasPermission('bills', 'debit')
            || ($b->status === 'approved' && $user->hasPermission('payments', 'create'))
        );
        $canDebitDelete = $canDebitStage && $hasDebit && (
            $user->isAdmin() || $user->hasPermission('tax_bills', 'debit_delete')
        );
        $canDebit = $hasDebit ? $canDebitEdit : $canDebitCreate;
        return ['id'=>$b->id,'bill_number'=>$b->bill_number,'invoice_number'=>$b->invoice_number,'invoice_date'=>$b->invoice_date?->toDateString(),
            'abstract_bill_id'=>$b->abstract_bill_id,'abstract_number'=>$a?->abstract_number,'ra_no'=>$a?->ra_no,'status'=>$b->status,'current_level'=>$b->current_level,
            'taxable_amount'=>(float)$b->taxable_amount,'gst_amount'=>(float)$b->gst_amount,'total_amount'=>(float)$b->total_amount,
            'submitted_at'=>$b->submitted_at?->toDateTimeString(),'project'=>$wo?->project?->name,'subproject'=>$wo?->subproject?->name,'vendor'=>$wo?->vendor?->name,
            ...($includeItems ? ['items'=>$a->items->map(fn($item)=>[
                'id'=>$item->id,'sr_no'=>$item->workOrderItem?->sr_no,'wbs_code'=>$item->workOrderItem?->wbs_code,
                'description'=>$item->workOrderItem?->description,'unit'=>$item->workOrderItem?->unit,
                'boq_qty'=>(float)($item->workOrderItem?->quantity ?? 0),'prev_qty'=>(float)$item->prev_qty,'qty'=>(float)$item->qty,
                'rate'=>(float)$item->rate,'amount'=>(float)$item->amount,'gst_percent'=>(float)$item->gst_percent,
                'gst_amount'=>(float)$item->gst_amount,'retention_percent'=>(float)$item->retention_percent,
                'retention_amount'=>(float)$item->retention_amount,'total'=>(float)$item->total,
            ])->values()] : []),
            'documents'=>$documents->map(fn($document)=>['id'=>$document->id,'document_name'=>$document->document_name,'original_name'=>$document->original_name,'mime_type'=>$document->mime_type,'file_size'=>$document->file_size])->values(),
            'approvals'=>$b->approvals->map(fn($x)=>['level'=>$x->level,'approver'=>$x->approver?->name,'approver_id'=>$x->approver_id,'status'=>$x->status,'remarks'=>$x->remarks,'acted_at'=>$x->acted_at?->toDateTimeString()])->values(),
            'current_approver_id'=>$currentApproval?->approver_id,
            'action_level'=>$actionApproval?->level,
            'has_debit'=>$hasDebit,
            'can_act'=>$canApprove || $canReject,'can_approve'=>$canApprove,'can_reject'=>$canReject,'can_observe'=>$canObserve,
            'can_debit'=>$canDebit,'can_debit_create'=>$canDebitCreate,'can_debit_edit'=>$canDebitEdit,'can_debit_delete'=>$canDebitDelete];
    }
}
