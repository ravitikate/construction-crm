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
        $q=TaxBill::with(['abstract.workOrder.project:id,name','abstract.workOrder.subproject:id,name','abstract.workOrder.vendor:id,name','approvals.approver:id,name'])->orderByDesc('id');
        if($request->user()->user_type==='vendor') $q->whereHas('abstract.workOrder',fn($w)=>$w->where('vendor_id',$request->user()->vendor_id));
        if($request->filled('status')) $q->where('status',$request->query('status'));
        if($request->filled('search')) {
            $search=$request->query('search');
            $q->where(fn($bill)=>$bill->where('bill_number','like',"%{$search}%")
                ->orWhere('invoice_number','like',"%{$search}%"));
        }

        if($this->shouldPaginate($request)) {
            $page=$this->paginateQuery($request,$q);
            $page->through(fn($bill)=>$this->present($bill));

            return response()->json($page);
        }

        return response()->json($q->get()->map(fn($b)=>$this->present($b)));
    }
    public function show(Request $request, TaxBill $taxBill)
    {
        $taxBill->load(['abstract.invoices.documents','abstract.workOrder.project','abstract.workOrder.subproject','abstract.workOrder.vendor','approvals.approver:id,name']);
        if($request->user()->user_type==='vendor' && (int)$taxBill->abstract->workOrder->vendor_id !== (int)$request->user()->vendor_id) abort(403);
        return response()->json($this->present($taxBill));
    }
    public function act(Request $request, TaxBill $taxBill, NotificationService $notifications)
    {
        $data=$request->validate(['decision'=>'required|in:approve,reject','remarks'=>'nullable|string|max:500']);
        if($taxBill->status!=='in_approval') throw ValidationException::withMessages(['status'=>'This Bill is not awaiting approval.']);
        if($data['decision']==='reject' && trim($data['remarks']??'')==='') throw ValidationException::withMessages(['remarks'=>'A rejection reason is required.']);
        $actor=$request->user();
        $approval=$taxBill->approvals()->where('status','pending')->orderBy('level')->first();
        if(!$approval) throw ValidationException::withMessages(['status'=>'No pending approval level found.']);
        if((int)$approval->approver_id !== (int)$actor->id && !$actor->isAdmin()) abort(403,'Only the current level approver can act on this Bill.');
        \Illuminate\Support\Facades\DB::transaction(function()use($taxBill,$approval,$actor,$data){
            $approval->update(['status'=>$data['decision']==='approve'?'approved':'rejected','remarks'=>$data['remarks']??null,'acted_at'=>now()]);
            if($data['decision']==='reject') {
                $taxBill->approvals()->where('status','pending')->where('id','!=',$approval->id)->update(['status'=>'skipped','remarks'=>'Skipped after rejection at level '.$approval->level,'acted_at'=>now()]);
                $taxBill->update(['status'=>'rejected']);
                $taxBill->abstract()->update(['status'=>'rejected']);
            } else {
                $next=$taxBill->approvals()->where('status','pending')->orderBy('level')->first();
                if($next) $taxBill->update(['current_level'=>$next->level]);
                else { $taxBill->update(['status'=>'approved','current_level'=>$approval->level]); $taxBill->abstract()->update(['status'=>'approved']); }
            }
            BillEvent::create(['abstract_bill_id'=>$taxBill->abstract_bill_id,'action'=>'tax_bill_'.$data['decision'],'description'=>"Tax Bill {$taxBill->bill_number} {$data['decision']}d at level {$approval->level} by {$actor->name}".(!empty($data['remarks'])?' — '.$data['remarks']:''),'actor_id'=>$actor->id]);
            ActivityLogger::log('tax_bill.'.$data['decision'],"Tax Bill {$taxBill->bill_number} {$data['decision']}d at level {$approval->level} by {$actor->name}",$taxBill,['level'=>$approval->level]);
        });
        $taxBill = $taxBill->fresh();
        $abstract = $taxBill->abstract()->with('workOrder.project','workOrder.subproject','workOrder.vendor')->first();
        if ($data['decision'] === 'reject') $notifications->notifyBill($abstract, 'rejected', ['actor'=>$actor->name,'remarks'=>$data['remarks']??'']);
        elseif ($taxBill->status === 'approved') $notifications->notifyBill($abstract, 'approved', ['actor'=>$actor->name]);
        else {
            $next=$taxBill->approvals()->where('status','pending')->with('approver')->orderBy('level')->first();
            if($next?->approver) $notifications->notifyBill($abstract, 'approved_level', ['user'=>$next->approver,'actor'=>$actor->name,'next_approver'=>$next->approver->name]);
        }
        return $this->show($request,$taxBill);
    }
    private function present(TaxBill $b): array
    {
        $a=$b->abstract; $wo=$a?->workOrder;
        $invoices=$a?->relationLoaded('invoices') ? $a->invoices : collect();
        $invoice=$invoices->firstWhere('invoice_number',$b->invoice_number);
        $documents=$invoice?->relationLoaded('documents') ? $invoice->documents : collect();
        $currentApproval=$b->status==='in_approval' ? $b->approvals->firstWhere('status','pending') : null;
        $user=auth()->user();
        return ['id'=>$b->id,'bill_number'=>$b->bill_number,'invoice_number'=>$b->invoice_number,'invoice_date'=>$b->invoice_date?->toDateString(),
            'abstract_bill_id'=>$b->abstract_bill_id,'abstract_number'=>$a?->abstract_number,'ra_no'=>$a?->ra_no,'status'=>$b->status,'current_level'=>$b->current_level,
            'taxable_amount'=>(float)$b->taxable_amount,'gst_amount'=>(float)$b->gst_amount,'total_amount'=>(float)$b->total_amount,
            'submitted_at'=>$b->submitted_at?->toDateTimeString(),'project'=>$wo?->project?->name,'subproject'=>$wo?->subproject?->name,'vendor'=>$wo?->vendor?->name,
            'documents'=>$documents->map(fn($document)=>['id'=>$document->id,'document_name'=>$document->document_name,'original_name'=>$document->original_name,'mime_type'=>$document->mime_type,'file_size'=>$document->file_size])->values(),
            'approvals'=>$b->approvals->map(fn($x)=>['level'=>$x->level,'approver'=>$x->approver?->name,'approver_id'=>$x->approver_id,'status'=>$x->status,'remarks'=>$x->remarks,'acted_at'=>$x->acted_at?->toDateTimeString()])->values(),
            'current_approver_id'=>$currentApproval?->approver_id,
            'can_act'=>$currentApproval && $user && ((int)$currentApproval->approver_id === (int)$user->id || $user->isAdmin())];
    }
}
