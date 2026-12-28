<?php

namespace App\Modules\Billing\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Billing\Models\AbstractBill;
use App\Modules\Billing\Models\BillDocument;
use App\Modules\Billing\Models\BillEvent;
use App\Modules\Billing\Models\BillHold;
use App\Modules\Billing\Models\BillMessage;
use App\Modules\Billing\Models\WorkOrder;
use App\Modules\Billing\Models\Invoice;
use App\Modules\Billing\Services\BillingService;
use App\Modules\Billing\Services\NotificationService;
use App\Modules\Billing\Services\TopsheetService;
use App\Services\ActivityLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use App\Modules\Billing\Models\Payment;

class AbstractBillController extends Controller
{
    public function __construct(
        private BillingService $billing,
        private TopsheetService $topsheet,
        private NotificationService $notifier,
    ) {}

    /** List bills — vendors see only their own; others see everything in scope. */
    public function index(Request $request)
    {
        $user = $request->user();
        $q = AbstractBill::with(['workOrder.vendor:id,name', 'workOrder.project:id,name,short_code', 'workOrder.subproject:id,name'])
            ->whereHas('workOrder.project')
            ->orderByDesc('id');

        if ($user->user_type === 'vendor') {
            $q->whereHas('workOrder', fn ($w) => $w->where('vendor_id', $user->vendor_id));
        }
        if ($request->filled('status')) {
            $statuses = array_filter(array_map('trim', explode(',', (string) $request->status)));
            if (count($statuses) > 1) {
                $q->whereIn('status', $statuses);
            } elseif (count($statuses) === 1) {
                $q->where('status', $statuses[0]);
            }
        }
        if ($request->filled('work_order_id')) $q->where('work_order_id', $request->work_order_id);
        if ($request->filled('project_id')) $q->whereHas('workOrder', fn ($w) => $w->where('project_id', $request->project_id));
        if ($request->filled('subproject_id')) $q->whereHas('workOrder', fn ($w) => $w->where('subproject_id', $request->subproject_id));
        if ($request->filled('search')) {
            $s = $request->search;
            $q->where(fn ($search) => $search->where('abstract_number', 'like', "%{$s}%")
                ->orWhereHas('workOrder.vendor', fn ($vendor) => $vendor->where('name', 'like', "%{$s}%")));
        }

        if ($this->shouldPaginate($request)) {
            // Lightweight grouped status counts (respecting project/tower/vendor scope)
            $countBase = AbstractBill::query()->whereHas('workOrder.project');
            if ($request->user()->user_type === 'vendor') {
                $countBase->whereHas('workOrder', fn ($w) => $w->where('vendor_id', $request->user()->vendor_id));
            }
            if ($request->filled('work_order_id')) $countBase->where('work_order_id', $request->work_order_id);
            if ($request->filled('project_id')) $countBase->whereHas('workOrder', fn ($w) => $w->where('project_id', $request->project_id));
            if ($request->filled('subproject_id')) $countBase->whereHas('workOrder', fn ($w) => $w->where('subproject_id', $request->subproject_id));
            $statusCounts = $countBase->selectRaw('status, COUNT(*) as c')->groupBy('status')->pluck('c', 'status');
            $counts = [
                'pending' => (int) ($statusCounts['draft'] ?? 0) + (int) ($statusCounts['in_approval'] ?? 0),
                'approved' => (int) ($statusCounts['abstract_approved'] ?? 0) + (int) ($statusCounts['approved'] ?? 0),
                'rejected' => (int) ($statusCounts['rejected'] ?? 0),
            ];

            $page = $this->paginateQuery($request, $this->withListRowData($q));
            $page->through(fn ($bill) => $this->listRow($bill));

            return response()->json(array_merge($page->toArray(), ['counts' => $counts]));
        }

        return response()->json($q->get()->map(fn ($b) => $this->listRow($b)));
    }

    /** Bills awaiting my approval (approver inbox). */
    public function pending(Request $request)
    {
        $user = $request->user();
        $q = AbstractBill::with(['workOrder.vendor:id,name', 'workOrder.project:id,name', 'workOrder.subproject:id,name'])
            ->where('status', 'in_approval')
            ->whereHas('approvals', fn ($q) => $q->where('approver_id', $user->id)->where('status', 'pending'))
            ->orderByDesc('id');
        if ($request->filled('search')) {
            $search = $request->search;
            $q->where(fn ($query) => $query->where('abstract_number', 'like', "%{$search}%")
                ->orWhereHas('workOrder.vendor', fn ($vendor) => $vendor->where('name', 'like', "%{$search}%")));
        }

        if ($this->shouldPaginate($request)) {
            // Lightweight grouped status counts (respecting project/tower/vendor scope)
            $countBase = AbstractBill::query()->whereHas('workOrder.project');
            if ($request->user()->user_type === 'vendor') {
                $countBase->whereHas('workOrder', fn ($w) => $w->where('vendor_id', $request->user()->vendor_id));
            }
            if ($request->filled('work_order_id')) $countBase->where('work_order_id', $request->work_order_id);
            if ($request->filled('project_id')) $countBase->whereHas('workOrder', fn ($w) => $w->where('project_id', $request->project_id));
            if ($request->filled('subproject_id')) $countBase->whereHas('workOrder', fn ($w) => $w->where('subproject_id', $request->subproject_id));
            $statusCounts = $countBase->selectRaw('status, COUNT(*) as c')->groupBy('status')->pluck('c', 'status');
            $counts = [
                'pending' => (int) ($statusCounts['draft'] ?? 0) + (int) ($statusCounts['in_approval'] ?? 0),
                'approved' => (int) ($statusCounts['abstract_approved'] ?? 0) + (int) ($statusCounts['approved'] ?? 0),
                'rejected' => (int) ($statusCounts['rejected'] ?? 0),
            ];

            $page = $this->paginateQuery($request, $this->withListRowData($q));
            $page->through(fn ($bill) => $this->listRow($bill));

            return response()->json(array_merge($page->toArray(), ['counts' => $counts]));
        }

        return response()->json($q->get()->map(fn ($b) => $this->listRow($b)));
    }

    /** Create an instance debit assigned to one employee; applied to their next bill. */
    public function createInstanceDebit(Request $request)
    {
        $actor = $request->user();
        abort_unless($actor->isAdmin() || $actor->can_instance_debit, 403, 'You are not assigned permission to create instance debits.');
        $data = $request->validate([
            'assigned_user_id' => 'required|exists:users,id', 'vendor_id' => 'required|exists:vendors,id',
            'work_order_id' => 'nullable|exists:work_orders,id', 'head' => 'required|string|max:120',
            'amount' => 'required|numeric|min:0.01', 'reason' => 'nullable|string|max:500',
        ]);
        $row = \App\Modules\Billing\Models\InstanceDebit::create($data + ['created_by' => $actor->id, 'status' => 'pending']);
        \App\Services\ActivityLogger::log('bill.instance_debit_created', "Instance debit ₹ {$row->amount} assigned to employee #{$row->assigned_user_id}", $row);
        return response()->json(['instance_debit' => $row->load('assignedUser', 'vendor', 'workOrder')], 201);
    }

    public function instanceDebits(Request $request)
    {
        abort_unless($request->user()->isAdmin() || $request->user()->can_instance_debit, 403);
        $q = \App\Modules\Billing\Models\InstanceDebit::with('assignedUser', 'vendor', 'workOrder', 'appliedBill')->latest();
        if (!$request->user()->isAdmin()) $q->where('assigned_user_id', $request->user()->id);

        if ($this->shouldPaginate($request)) {
            return response()->json($this->paginateQuery($request, $q));
        }

        return response()->json(['data' => $q->get()]);
    }

    /** Accounts queue: fully approved Tax Bills awaiting or receiving payment. */
    public function accountsQueue(Request $request)
    {
        $q = AbstractBill::with(['workOrder.project', 'workOrder.subproject', 'workOrder.vendor', 'taxBills'])
            ->whereHas('workOrder.project')
            ->where('status', 'approved')
            ->whereHas('taxBills', fn ($tb) => $tb->where('status', 'approved'))
            ->orderByDesc('id');
        if ($request->filled('project_id')) {
            $q->whereHas('workOrder', fn ($w) => $w->where('project_id', $request->project_id));
        }
        if ($request->filled('subproject_id')) {
            $q->whereHas('workOrder', fn ($w) => $w->where('subproject_id', $request->subproject_id));
        }
        if ($request->filled('search')) {
            $search = $request->search;
            $q->where(fn ($query) => $query->where('abstract_number', 'like', "%{$search}%")
                ->orWhereHas('taxBills', fn ($tb) => $tb->where('bill_number', 'like', "%{$search}%")->orWhere('invoice_number', 'like', "%{$search}%"))
                ->orWhereHas('workOrder.vendor', fn ($vendor) => $vendor->where('name', 'like', "%{$search}%")));
        }
        if ($this->shouldPaginate($request)) {
            // Lightweight grouped status counts (respecting project/tower/vendor scope)
            $countBase = AbstractBill::query()->whereHas('workOrder.project');
            if ($request->user()->user_type === 'vendor') {
                $countBase->whereHas('workOrder', fn ($w) => $w->where('vendor_id', $request->user()->vendor_id));
            }
            if ($request->filled('work_order_id')) $countBase->where('work_order_id', $request->work_order_id);
            if ($request->filled('project_id')) $countBase->whereHas('workOrder', fn ($w) => $w->where('project_id', $request->project_id));
            if ($request->filled('subproject_id')) $countBase->whereHas('workOrder', fn ($w) => $w->where('subproject_id', $request->subproject_id));
            $statusCounts = $countBase->selectRaw('status, COUNT(*) as c')->groupBy('status')->pluck('c', 'status');
            $counts = [
                'pending' => (int) ($statusCounts['draft'] ?? 0) + (int) ($statusCounts['in_approval'] ?? 0),
                'approved' => (int) ($statusCounts['abstract_approved'] ?? 0) + (int) ($statusCounts['approved'] ?? 0),
                'rejected' => (int) ($statusCounts['rejected'] ?? 0),
            ];

            $page = $this->paginateQuery($request, $this->withListRowData($q));
            $page->through(fn ($bill) => $this->listRow($bill));

            return response()->json(array_merge($page->toArray(), ['counts' => $counts]));
        }

        $rows = $q->get()->map(fn ($b) => $this->listRow($b));
        return response()->json(['data' => $rows]);
    }

    /** Delay report: currently pending approval owner + date-range filters. */
    public function delayReport(Request $request)
    {
        $filters = $request->validate(['user_id' => 'nullable|integer|exists:users,id', 'from' => 'nullable|date', 'to' => 'nullable|date|after_or_equal:from']);
        $q = AbstractBill::with(['workOrder.project', 'workOrder.subproject', 'workOrder.vendor', 'approvals.approver'])
            ->where('status', 'in_approval');
        if (!empty($filters['from'])) $q->whereDate('submitted_at', '>=', $filters['from']);
        if (!empty($filters['to'])) $q->whereDate('submitted_at', '<=', $filters['to']);
        if (!empty($filters['user_id'])) $q->whereHas('approvals', fn ($a) => $a->where('status', 'pending')->where('approver_id', $filters['user_id']));

        if ($this->shouldPaginate($request)) {
            $page = $this->paginateQuery($request, $this->withListRowData($q->latest('submitted_at')));
            $page->through(function ($bill) {
                $pending = $bill->approvals->firstWhere('status', 'pending');

                return [...$this->listRow($bill), 'pending_user' => $pending?->approver?->name, 'pending_user_id' => $pending?->approver_id, 'pending_since' => $pending?->created_at, 'days_pending' => $pending?->created_at?->diffInDays(now()) ?? 0];
            });

            return response()->json($page);
        }

        $rows = $q->latest('submitted_at')->get()->map(function ($b) {
            $pending = $b->approvals->firstWhere('status', 'pending');
            return [...$this->listRow($b), 'pending_user' => $pending?->approver?->name, 'pending_user_id' => $pending?->approver_id, 'pending_since' => $pending?->created_at, 'days_pending' => $pending?->created_at?->diffInDays(now()) ?? 0];
        });
        return response()->json(['data' => $rows, 'filters' => $filters]);
    }

    public function show(Request $request, AbstractBill $abstractBill)
    {
        $user = $request->user();
        if ($user->user_type === 'vendor' && (int) $abstractBill->workOrder->vendor_id !== (int) $user->vendor_id) {
            abort(403, 'You can only view your own bills.');
        }

        $abstractBill->load([
            'workOrder.project:id,name,short_code', 'workOrder.subproject:id,name',
            'workOrder.vendor', 'workOrder.billingCompany',
            'items.workOrderItem', 'approvals.approver:id,name,email',
            'debitNote.lines', 'documents', 'invoices.documents', 'submitter:id,name', 'events.actor:id,name',
            'messages.sender:id,name,user_type', 'holds', 'payments',
        ]);

        return response()->json([
            ...$this->listRow($abstractBill),
            'items' => $abstractBill->items->map(fn ($it) => [
                'id' => $it->id, 'work_order_item_id' => $it->work_order_item_id,
                'sr_no' => $it->workOrderItem?->sr_no, 'wbs_code' => $it->workOrderItem?->wbs_code,
                'description' => $it->workOrderItem?->description, 'unit' => $it->workOrderItem?->unit,
                'boq_qty' => (float) $it->workOrderItem?->quantity,
                'prev_qty' => (float) $it->prev_qty, 'qty' => (float) $it->qty,
                'rate' => (float) $it->rate, 'amount' => (float) $it->amount,
                'gst_percent' => (float) $it->gst_percent, 'gst_amount' => (float) $it->gst_amount,
                'retention_percent' => (float) $it->retention_percent, 'retention_amount' => (float) $it->retention_amount,
                'total' => (float) $it->total,
            ]),
            'approvals' => $abstractBill->approvals->map(fn ($a) => [
                'id' => $a->id, 'level' => $a->level,
                'approver' => $a->approver ? ['id' => $a->approver->id, 'name' => $a->approver->name, 'email' => $a->approver->email] : null,
                'status' => $a->status, 'remarks' => $a->remarks,
                'due_at' => $a->due_at?->toDateTimeString(), 'acted_at' => $a->acted_at?->toDateTimeString(),
            ]),
            'debit_note' => $abstractBill->debitNote ? [
                ...$abstractBill->debitNote->toArray(),
                'lines' => $abstractBill->debitNote->lines->map(fn ($l) => ['id' => $l->id, 'head' => $l->head, 'amount' => (float) $l->amount]),
            ] : null,
            'holds' => $abstractBill->holds->map(fn ($h) => [
                'id' => $h->id, 'amount' => (float) $h->amount, 'reason' => $h->reason,
                'released_at' => $h->released_at?->toDateTimeString(),
            ]),
            'documents' => $abstractBill->documents
                ->where('document_type', 'abstract')
                ->map(fn (BillDocument $document) => $this->documentData($document))->values(),
            'invoices' => $abstractBill->invoices->map(fn (Invoice $invoice) => [
                ...$invoice->toArray(),
                'documents' => $invoice->documents
                    ->map(fn (BillDocument $document) => $this->documentData($document))->values(),
            ])->values(),
            'events' => $abstractBill->events
                ->filter(function ($e) use ($request) {
                    $isBillEvent = str_starts_with((string) $e->description, '[Bill]');
                    return $request->query('scope') === 'bill' ? $isBillEvent : ! $isBillEvent;
                })
                ->values()
                ->map(fn ($e) => [
                    'id' => $e->id, 'action' => $e->action, 'description' => $e->description,
                    'actor' => $e->actor?->name, 'created_at' => $e->created_at?->toDateTimeString(),
                ]),
            'messages' => ($this->canObserveBill($user, $abstractBill)
                ? $abstractBill->messages->where('scope', $request->query('scope') === 'bill' ? 'bill' : 'abstract')->values()
                : collect()
            )->map(fn ($m) => [
                'id' => $m->id, 'body' => $m->body, 'sender' => $m->sender?->name,
                'sender_id' => $m->sender_id, 'sender_type' => $m->sender?->user_type,
                'kind' => $m->kind ?? 'message',
                'scope' => $m->scope ?? 'abstract',
                'created_at' => $m->created_at?->toDateTimeString(),
            ]),
            'can' => $this->abilities($user, $abstractBill),
            'active_payment' => (float) $abstractBill->payments->sum('amount'),
            'payments' => $abstractBill->payments->sortByDesc('id')->values()->map(fn ($p) => [
                'id' => $p->id,
                'payment_date' => $p->payment_date?->toDateString(),
                'amount' => (float) $p->amount,
                'payment_type' => $p->payment_type,
                'mode' => $p->mode,
                'utr' => $p->utr,
                'remarks' => $p->remarks,
                'created_at' => $p->created_at?->toDateTimeString(),
            ]),
            'tax_bill' => \App\Modules\Billing\Models\TaxBill::where('abstract_bill_id', $abstractBill->id)
                ->latest('id')
                ->first(['id', 'bill_number', 'invoice_number', 'status', 'current_level']),
        ]);
    }

    /**
     * Vendor creates a draft abstract for a work order by entering quantities
     * directly (like the "Create Bill" screen).
     * Body: { work_order_id, bill_date?, remarks?, items: [{work_order_item_id, qty}] }
     */
    public function store(Request $request)
    {
        $data = $request->validate([
            'work_order_id' => 'required|exists:work_orders,id',
            'bill_date' => 'nullable|date',
            'remarks' => 'nullable|string|max:500',
            'items' => 'required|array|min:1',
            'items.*.work_order_item_id' => 'required|integer',
            'items.*.qty' => 'required|numeric|min:0',
        ] + $this->documentValidationRules());
        $this->validateDocumentNames($request, $data);

        $wo = WorkOrder::findOrFail($data['work_order_id']);
        $this->authorizeVendor($request, $wo);

        $rows = collect($data['items'])->mapWithKeys(fn ($i) => [$i['work_order_item_id'] => $i['qty']])->all();
        $storedPaths = [];
        try {
            $bill = DB::transaction(function () use ($request, $wo, $rows, $data, &$storedPaths) {
                $bill = $this->billing->saveDraft($wo, $rows, $request->user(), $data['bill_date'] ?? null, $data['remarks'] ?? null);
                $instance = \App\Modules\Billing\Models\InstanceDebit::where('assigned_user_id', $request->user()->id)
                    ->where('vendor_id', $wo->vendor_id)->where('status', 'pending')
                    ->where(fn ($q) => $q->whereNull('work_order_id')->orWhere('work_order_id', $wo->id))->oldest()->first();
                if ($instance) {
                    $this->billing->saveDebit($bill, ['reason' => $instance->reason ?: 'Instance debit', 'lines' => [['head' => $instance->head, 'amount' => $instance->amount]]], $request->user());
                    $instance->update(['status' => 'applied', 'applied_bill_id' => $bill->id]);
                }
                $this->storeDocuments($request, $bill, null, $storedPaths);
                return $bill;
            });
        } catch (\Throwable $exception) {
            $this->cleanupStoredFiles($storedPaths);
            throw $exception;
        }

        return response()->json($this->show($request, $bill)->getData(true), 201);
    }

    public function update(Request $request, AbstractBill $abstractBill)
    {
        $this->authorizeVendor($request, $abstractBill->workOrder);

        $data = $request->validate([
            'bill_date' => 'nullable|date',
            'remarks' => 'nullable|string|max:500',
            'items' => 'required|array|min:1',
            'items.*.work_order_item_id' => 'required|integer',
            'items.*.qty' => 'required|numeric|min:0',
        ]);

        $rows = collect($data['items'])->mapWithKeys(fn ($i) => [$i['work_order_item_id'] => $i['qty']])->all();
        $this->billing->updateDraft($abstractBill, $rows, $request->user());
        $abstractBill->update([
            'bill_date' => $data['bill_date'] ?? $abstractBill->bill_date,
            'remarks' => $data['remarks'] ?? $abstractBill->remarks,
        ]);

        return response()->json($this->show($request, $abstractBill->fresh())->getData(true));
    }

    /** Vendor submits the draft for approval (level 1 → 2 → ...). */
    public function submit(Request $request, AbstractBill $abstractBill)
    {
        $this->authorizeVendor($request, $abstractBill->workOrder);
        $bill = $this->billing->submit($abstractBill, $request->user());
        return response()->json($this->show($request, $bill)->getData(true));
    }

    /** Approver acts on the current level: approve | reject (+ remarks; reject requires a reason). */
    public function act(Request $request, AbstractBill $abstractBill)
    {
        $data = $request->validate([
            'decision' => 'required|in:approve,reject',
            'remarks' => 'nullable|string|max:500',
        ]);
        $actor = $request->user();
        $permission = $data['decision'] === 'approve' ? 'approve_abstract' : 'reject_abstract';
        $canReachApproval = $this->billing->canApprove($abstractBill, $actor);
        abort_unless($canReachApproval || $actor->isAdmin() || $actor->hasPermission('bills', $permission), 403, 'You do not have permission to perform this abstract action.');
        $stage = \App\Support\ModuleHooks::run('settings.debit_stage', null, 'both');
        $instance = \App\Modules\Billing\Models\InstanceDebit::where('assigned_user_id', $actor->id)->where('vendor_id', $abstractBill->workOrder->vendor_id)->where('status', 'pending')->where(fn ($q) => $q->whereNull('work_order_id')->orWhere('work_order_id', $abstractBill->work_order_id))->oldest()->first();
        if ($instance && ($stage !== 'invoice' || $abstractBill->invoices()->exists())) {
            $existing = $abstractBill->debitNote()->with('lines')->first();
            $lines = $existing?->lines->map(fn ($l) => ['head' => $l->head, 'amount' => $l->amount])->values()->all() ?? [];
            $lines[] = ['head' => $instance->head, 'amount' => $instance->amount];
            $this->billing->saveDebit($abstractBill, ['reason' => $existing?->reason ?: $instance->reason ?: 'Instance debit', 'steel' => $existing?->steel, 'cement' => $existing?->cement, 'electricity' => $existing?->electricity, 'other' => $existing?->other, 'hold_bill_amount' => $existing?->hold_bill_amount, 'advance_recovery' => $existing?->advance_recovery, 'safety_debit' => $existing?->safety_debit, 'quality_debit' => $existing?->quality_debit, 'housekeeping' => $existing?->housekeeping, 'poor_performance' => $existing?->poor_performance, 'lines' => $lines], $actor);
            $instance->update(['status' => 'applied', 'applied_bill_id' => $abstractBill->id]);
        }
        $bill = $this->billing->act($abstractBill, $actor, $data['decision'], $data['remarks'] ?? null);
        return response()->json($this->show($request, $bill)->getData(true));
    }

    /**
     * Approver adds a debit note.
     * Fields: hold_bill_amount, advance_recovery, steel, cement, electricity,
     * other, safety_debit, quality_debit, housekeeping, poor_performance,
     * stage_description, bill_description, lines:[{head, amount}] (custom heads)
     */
    public function saveDebit(Request $request, AbstractBill $abstractBill)
    {
        $data = $request->validate([
            'reason' => 'nullable|string|max:255',
            'hold_bill_amount' => 'nullable|numeric|min:0',
            'advance_recovery' => 'nullable|numeric|min:0',
            'steel' => 'nullable|numeric|min:0',
            'cement' => 'nullable|numeric|min:0',
            'electricity' => 'nullable|numeric|min:0',
            'other' => 'nullable|numeric|min:0',
            'safety_debit' => 'nullable|numeric|min:0',
            'quality_debit' => 'nullable|numeric|min:0',
            'housekeeping' => 'nullable|numeric|min:0',
            'poor_performance' => 'nullable|numeric|min:0',
            'stage_description' => 'nullable|string|max:255',
            'bill_description' => 'nullable|string|max:255',
            'lines' => 'nullable|array',
            'lines.*.head' => 'required_with:lines|string|max:120',
            'lines.*.amount' => 'required_with:lines|numeric|min:0',
        ]);
        $this->authorizeVendor($request, $abstractBill->workOrder);
        if ($abstractBill->payments()->exists()) {
            return response()->json(['message' => 'This bill already has a payment recorded. Debit details and edits are locked.'], 422);
        }
        $actor = $request->user();
        $hasDebit = $abstractBill->debitNote()->exists();
        $isTaxStage = in_array($abstractBill->status, ['abstract_approved', 'bill_in_approval', 'approved']);
        $canDebitByRole = $isTaxStage
            ? (
                $actor->isAdmin()
                || ($hasDebit ? $actor->hasPermission('tax_bills', 'debit_edit') : $actor->hasPermission('tax_bills', 'debit_create'))
                || $actor->hasPermission('bills', 'debit')
                || ($abstractBill->status === 'approved' && $actor->hasPermission('payments', 'create'))
            )
            : (
                $actor->isAdmin()
                || $actor->hasPermission('bills', 'debit')
                || $abstractBill->approvals()->where('approver_id', $actor->id)->where('status', 'pending')->exists()
            );
        abort_unless($canDebitByRole, 403, $hasDebit ? 'You do not have permission to edit debit details.' : 'You do not have permission to add debit details.');
        $stage = \App\Support\ModuleHooks::run('settings.debit_stage', null, 'both');
        if ($stage === 'invoice' && !$abstractBill->invoices()->exists()) return response()->json(['message' => 'Debit can be entered only after the tax invoice is received.'], 422);
        if ($stage === 'abstract' && $abstractBill->invoices()->exists()) return response()->json(['message' => 'Debit entry is closed after the tax invoice is received.'], 422);
        $this->billing->saveDebit($abstractBill, $data, $actor);
        return response()->json($this->show($request, $abstractBill->fresh())->getData(true));
    }

    /** Delete the debit note on a bill (role-based: tax_bills.debit_delete or admin). */
    public function deleteDebit(Request $request, AbstractBill $abstractBill)
    {
        $this->authorizeVendor($request, $abstractBill->workOrder);
        if ($abstractBill->payments()->exists()) {
            return response()->json(['message' => 'This bill already has a payment recorded. Debit details cannot be deleted.'], 422);
        }
        $actor = $request->user();
        abort_unless(
            $actor->isAdmin() || $actor->hasPermission('tax_bills', 'debit_delete'),
            403,
            'You do not have permission to delete debit details.'
        );
        $this->billing->deleteDebit($abstractBill, $actor);
        return response()->json($this->show($request, $abstractBill->fresh())->getData(true));
    }

    /** Release a hold on this bill (increases net payable). */
    public function releaseHold(Request $request, AbstractBill $abstractBill, BillHold $hold)
    {
        if ($abstractBill->payments()->exists()) {
            return response()->json(['message' => 'This bill already has a payment recorded. Holds cannot be modified.'], 422);
        }
        $bill = $this->billing->releaseHold($abstractBill, $hold, $request->user());
        return response()->json($this->show($request, $bill)->getData(true));
    }

    /** Observations (kind=observation) + chat messages (kind=message) on the bill. */
    public function message(Request $request, AbstractBill $abstractBill)
    {
        abort_unless($this->canObserveBill($request->user(), $abstractBill), 403, 'You do not have permission to post bill observations or messages.');

        $data = $request->validate([
            'body' => 'required|string|max:2000',
            'kind' => 'nullable|in:message,observation',
            'scope' => 'nullable|in:abstract,bill',
        ]);

        $msg = $this->billing->addMessage($abstractBill, $request->user(), $data['body'], $data['kind'] ?? 'message', $data['scope'] ?? 'abstract');

        return response()->json(['message' => 'Sent', 'id' => $msg->id, 'kind' => $msg->kind, 'scope' => $msg->scope], 201);
    }

    /** Vendor submits the tax invoice after final approval. */
    public function submitInvoice(Request $request, AbstractBill $abstractBill)
    {
        $this->authorizeVendor($request, $abstractBill->workOrder);

        $data = $request->validate([
            'invoice_number' => 'required|string|max:100',
            'invoice_date' => 'nullable|date',
            'taxable_amount' => 'nullable|numeric|min:0',
            'gst_amount' => 'nullable|numeric|min:0',
        ] + $this->documentValidationRules());
        $this->validateDocumentNames($request, $data);

        $storedPaths = [];
        try {
            $invoice = DB::transaction(function () use ($request, $abstractBill, $data, &$storedPaths) {
                $invoice = $this->billing->submitInvoice($abstractBill, $data, $request->user());
                $this->storeDocuments($request, $abstractBill, $invoice, $storedPaths);
                return $invoice->load('documents');
            });
        } catch (\Throwable $exception) {
            $this->cleanupStoredFiles($storedPaths);
            throw $exception;
        }

        return response()->json([
            ...$invoice->toArray(),
            'documents' => $invoice->documents->map(fn (BillDocument $document) => $this->documentData($document))->values(),
        ], 201);
    }

    public function downloadDocument(Request $request, AbstractBill $abstractBill, BillDocument $billDocument)
    {
        abort_unless((int) $billDocument->abstract_bill_id === (int) $abstractBill->id, 404);
        $this->authorizeVendor($request, $abstractBill->workOrder);
        abort_unless(Storage::disk('local')->exists($billDocument->file_path), 404, 'Document file not found.');

        return Storage::disk('local')->download($billDocument->file_path, basename($billDocument->original_name));
    }

    private function documentValidationRules(): array
    {
        return [
            'documents' => 'sometimes|array|max:10',
            'documents.*' => 'required|file|max:10240|mimes:pdf,doc,docx,xls,xlsx,jpg,jpeg,png',
            'document_names' => 'required_with:documents|array|max:10',
            'document_names.*' => 'required|string|max:150',
        ];
    }

    private function validateDocumentNames(Request $request, array $data): void
    {
        $files = $request->file('documents', []);
        $names = $data['document_names'] ?? [];
        if (array_keys($files) !== array_keys($names)) {
            throw ValidationException::withMessages(['document_names' => 'Provide a name for each uploaded document.']);
        }
        foreach ($names as $name) {
            if (!is_string($name) || trim($name) === '') {
                throw ValidationException::withMessages(['document_names' => 'Document names cannot be blank.']);
            }
        }
    }

    private function storeDocuments(Request $request, AbstractBill $bill, ?Invoice $invoice, array &$storedPaths): void
    {
        $names = $request->input('document_names', []);
        foreach ($request->file('documents', []) as $index => $file) {
            $path = $file->store("bill-documents/{$bill->id}", 'local');
            if (!is_string($path) || $path === '') {
                throw new \RuntimeException('Unable to store uploaded document.');
            }
            $storedPaths[] = $path;

            $bill->documents()->create([
                'invoice_id' => $invoice?->id,
                'document_type' => $invoice ? 'tax_invoice' : 'abstract',
                'document_name' => trim($names[$index]),
                'original_name' => mb_substr(basename(str_replace('\\', '/', $file->getClientOriginalName())), 0, 255),
                'file_path' => $path,
                'mime_type' => $file->getMimeType(),
                'file_size' => (int) $file->getSize(),
                'uploaded_by' => $request->user()->id,
            ]);
        }
    }

    private function cleanupStoredFiles(array $storedPaths): void
    {
        if ($storedPaths) {
            Storage::disk('local')->delete($storedPaths);
        }
    }

    private function documentData(BillDocument $document): array
    {
        return [
            'id' => $document->id,
            'invoice_id' => $document->invoice_id,
            'document_type' => $document->document_type,
            'document_name' => $document->document_name,
            'original_name' => $document->original_name,
            'mime_type' => $document->mime_type,
            'file_size' => $document->file_size,
        ];
    }

    /** The auto-generated Top Sheet (mirrors the reference image). */
    public function topsheet(Request $request, AbstractBill $abstractBill)
    {
        $user = $request->user();
        if ($user->user_type === 'vendor' && (int) $abstractBill->workOrder->vendor_id !== (int) $user->vendor_id) {
            abort(403);
        }
        return response()->json($this->topsheet->build($abstractBill));
    }

    /** Record a payment against an approved bill (accounts team). */
    public function recordPayment(Request $request, AbstractBill $abstractBill)
    {
        if ($abstractBill->status !== 'approved') {
            throw ValidationException::withMessages(['status' => 'Payments can only be recorded on approved bills.']);
        }
        $data = $request->validate([
            'payment_date' => 'required|date',
            'amount' => 'required|numeric|min:0.01',
            'payment_type' => 'nullable|in:full,partial',
            'gateway' => 'nullable|in:manual,razorpay,phonepe,paytm',
            'gateway_reference' => 'nullable|string|max:120',
            'mode' => 'nullable|in:bank,cheque,upi',
            'utr' => 'nullable|string|max:100',
            'remarks' => 'nullable|string|max:500',
        ]);

        $alreadyPaid = (float) $abstractBill->payments()->sum('amount');
        $remaining = max(0, (float) $abstractBill->net_payable - $alreadyPaid);
        if ((float) $data['amount'] > $remaining + 0.01) {
            return response()->json(['message' => 'Payment cannot exceed the remaining payable amount.'], 422);
        }
        $data['payment_type'] = $data['payment_type'] ?? (((float) $data['amount'] + $alreadyPaid >= (float) $abstractBill->net_payable) ? 'full' : 'partial');
        $data['gateway'] = $data['gateway'] ?? 'manual';
        $payment = $abstractBill->payments()->create([...$data, 'recorded_by' => $request->user()->id]);
        BillEvent::create([
            'abstract_bill_id' => $abstractBill->id, 'action' => 'payment',
            'description' => "Payment of ₹ ".number_format((float) $data['amount'], 2)." recorded by {$request->user()->name}",
            'actor_id' => $request->user()->id,
        ]);
        ActivityLogger::log('bill.payment', "Payment ₹ ".number_format((float) $data['amount'], 2)." recorded on {$abstractBill->abstract_number} by {$request->user()->name}", $abstractBill);
        $this->notifier->notifyBill($abstractBill->fresh(), 'payment', ['amount' => $data['amount'], 'remarks' => '₹ '.number_format((float) $data['amount'], 2).' paid.']);

        return response()->json($payment, 201);
    }

    public function destroy(AbstractBill $abstractBill)
    {
        if (! in_array($abstractBill->status, ['draft', 'rejected'])) {
            return response()->json(['message' => 'Only draft or rejected bills can be deleted.'], 422);
        }
        $abstractBill->delete();
        ActivityLogger::log('bill.deleted', "Abstract {$abstractBill->abstract_number} deleted", $abstractBill);
        return response()->json(['message' => 'Bill deleted']);
    }

    private function authorizeVendor(Request $request, WorkOrder $wo): void
    {
        $user = $request->user();
        if (in_array($user->user_type, ['vendor']) && (int) $wo->vendor_id !== (int) $user->vendor_id) {
            abort(403, 'This work order belongs to another vendor.');
        }
    }

    private function canObserveBill($user, AbstractBill $bill): bool
    {
        if (! $user) {
            return false;
        }
        if ($user->isAdmin() || $user->hasPermission('bills', 'observe')) {
            return true;
        }
        return $user->user_type === 'vendor'
            && $bill->workOrder
            && (int) $bill->workOrder->vendor_id === (int) $user->vendor_id;
    }

    private function abilities($user, AbstractBill $bill): array
    {
        $isVendor = $user->user_type === 'vendor';
        $isApprover = $bill->approvals->contains(fn ($a) => (int) $a->approver_id === (int) $user->id && $a->status === 'pending');
        $canReachApproval = $this->billing->canApprove($bill, $user);

        $hasPayments = $bill->relationLoaded('payments')
            ? $bill->payments->isNotEmpty()
            : $bill->payments()->exists();
        $canDebitStage = ! $hasPayments && in_array($bill->status, ['in_approval', 'abstract_approved', 'bill_in_approval', 'approved']);
        $isTaxStage = in_array($bill->status, ['abstract_approved', 'bill_in_approval', 'approved']);
        $hasDebit = $bill->relationLoaded('debitNote')
            ? $bill->debitNote !== null
            : $bill->debitNote()->exists();
        $canDebitCreate = $canDebitStage && (
            $user->isAdmin()
            || $user->hasPermission('tax_bills', 'debit_create')
            || $user->hasPermission('bills', 'debit')
            || (! $isTaxStage && $isApprover)
            || ($bill->status === 'approved' && $user->hasPermission('payments', 'create'))
        );
        $canDebitEdit = $canDebitStage && (
            $user->isAdmin()
            || $user->hasPermission('tax_bills', 'debit_edit')
            || $user->hasPermission('bills', 'debit')
            || (! $isTaxStage && $isApprover)
            || ($bill->status === 'approved' && $user->hasPermission('payments', 'create'))
        );
        $canDebitDelete = $canDebitStage && $hasDebit && (
            $user->isAdmin() || $user->hasPermission('tax_bills', 'debit_delete')
        );

        return [
            'edit' => $bill->status === 'draft' && ($isVendor || $user->isAdmin()),
            'submit' => $bill->status === 'draft' && ($isVendor || $user->isAdmin()),
            'approve' => $canReachApproval,
            'reject' => $canReachApproval,
            'observe' => $this->canObserveBill($user, $bill),
            'debit' => $hasDebit ? $canDebitEdit : $canDebitCreate,
            'debit_create' => $canDebitCreate,
            'debit_edit' => $canDebitEdit,
            'debit_delete' => $canDebitDelete,
            'invoice' => $bill->status === 'abstract_approved' && ($isVendor || $user->isAdmin()),
            'payment' => $bill->status === 'approved' && ($user->isAdmin() || $user->hasPermission('payments', 'create')),
            'delete' => in_array($bill->status, ['draft', 'rejected']) && ($isVendor || $user->isAdmin()),
        ];
    }

    private function listRow(AbstractBill $b): array
    {
        $approvals = $b->relationLoaded('approvals')
            ? $b->approvals
            : $b->approvals()->with('approver:id,name')->orderBy('level')->get();
        $due = $approvals->firstWhere('status', 'pending')?->due_at;
        $paid = array_key_exists('list_paid_amount', $b->getAttributes())
            ? (float) $b->getAttribute('list_paid_amount')
            : (float) $b->payments()->sum('amount');
        $paidStatus = null;
        if ($b->status === 'approved') {
            $paidStatus = $paid >= (float) $b->net_payable - 0.01 ? 'Paid' : ($paid > 0 ? 'Partially Paid' : 'Unpaid');
        }
        $latestTaxBill = $b->relationLoaded('taxBills')
            ? $b->taxBills->sortByDesc('id')->first()
            : $b->taxBills()->latest('id')->first();

        // Round 3 — bills list "Work Status" column (image-10): every approver of the
        // current approval chain with their state + who is currently pending.
        $approvalChain = $approvals->map(fn ($a) => [
                'level' => $a->level,
                'approver_id' => $a->approver_id,
                'approver' => $a->approver?->name,
                'status' => $a->status,
                'acted_at' => $a->acted_at?->toDateTimeString(),
                'remarks' => $a->remarks,
            ])->all();
        $currentApprover = null;
        $currentApproverId = null;
        if ($b->status === 'in_approval') {
            $pending = collect($approvalChain)->firstWhere('status', 'pending');
            $currentApprover = $pending['approver'] ?? null;
            $currentApproverId = $pending['approver_id'] ?? null;
        }

        $debitNote = $b->debitNote;
        $debitTotal = $debitNote ? (float) $debitNote->total : 0.0;
        $openHolds = array_key_exists('list_open_hold_amount', $b->getAttributes())
            ? (float) $b->getAttribute('list_open_hold_amount')
            : (float) $b->holds()->whereNull('released_at')->sum('amount');
        $observationsCount = array_key_exists('observations_count', $b->getAttributes())
            ? (int) $b->getAttribute('observations_count')
            : $b->messages()->where('kind', 'observation')->where('scope', 'abstract')->count();
        $messagesCount = array_key_exists('messages_count', $b->getAttributes())
            ? (int) $b->getAttribute('messages_count')
            : $b->messages()->where('scope', 'abstract')->count();

        $user = auth()->user();
        $canReachApproval = $user && $this->billing->canApprove($b, $user, $approvals->firstWhere('status', 'pending'));

        return [
            'id' => $b->id,
            'abstract_number' => $b->abstract_number,
            'bill_number' => $latestTaxBill?->bill_number,
            'tax_bill_id' => $latestTaxBill?->id,
            'invoice_number' => $latestTaxBill?->invoice_number,
            'ra_no' => $b->ra_no,
            'bill_date' => optional($b->bill_date)->format('Y-m-d'),
            'status' => $b->status,
            'current_level' => $b->current_level,
            'total_amount' => (float) $b->total_amount,
            'gst_amount' => (float) $b->gst_amount,
            'gross_amount' => (float) $b->gross_amount,
            'retention_amount' => (float) $b->retention_amount,
            'advance_recovery' => (float) $b->advance_recovery,
            'hold_amount' => (float) $b->hold_amount,
            'debit_amount' => (float) $b->debit_amount,
            'net_payable' => (float) $b->net_payable,
            'paid_amount' => $paid,
            'payment_status' => $paidStatus,
            'remarks' => $b->remarks,
            'submitted_at' => $b->submitted_at?->toDateTimeString(),
            'work_order' => $b->workOrder ? [
                'id' => $b->workOrder->id,
                'order_number' => $b->workOrder->order_number,
                'vendor' => $b->workOrder->vendor?->name,
                'project' => $b->workOrder->project?->name,
                'project_id' => $b->workOrder->project?->id,
                'subproject' => $b->workOrder->subproject?->name,
                'subproject_id' => $b->workOrder->subproject?->id,
            ] : null,
            'due_at' => $due,
            // Round 3 additions (image-10 columns)
            'approval_chain' => $approvalChain,
            'current_approver' => $currentApprover,
            'current_approver_id' => $currentApproverId,
            'can_approve' => $canReachApproval && ($user->isAdmin() || $user->hasPermission('bills', 'approve_abstract')),
            'can_reject' => $canReachApproval && ($user->isAdmin() || $user->hasPermission('bills', 'reject_abstract')),
            'can_observe' => $this->canObserveBill($user, $b),
            'has_debit' => $b->debitNote !== null && $debitTotal > 0,
            'debit_total' => $debitTotal,
            'open_hold_amount' => $openHolds,
            'observations_count' => $observationsCount,
            'messages_count' => $messagesCount,
        ];
    }

    private function withListRowData($query)
    {
        return $query
            ->with(['approvals.approver:id,name', 'debitNote'])
            ->withSum('payments as list_paid_amount', 'amount')
            ->withSum(['holds as list_open_hold_amount' => fn ($holds) => $holds->whereNull('released_at')], 'amount')
            ->withCount([
                'messages as observations_count' => fn ($messages) => $messages->where('kind', 'observation')->where('scope', 'abstract'),
                'messages as messages_count' => fn ($messages) => $messages->where('scope', 'abstract'),
            ]);
    }
}
