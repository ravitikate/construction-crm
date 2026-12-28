<?php

namespace App\Modules\Billing\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Billing\Models\BudgetItem;
use App\Modules\Billing\Models\WorkOrder;
use App\Modules\Billing\Models\WorkOrderItem;
use App\Modules\Billing\Support\BudgetWbsAmountValidator;
use App\Modules\Billing\Support\WorkOrderBudgetCommitments;
use App\Services\ActivityLogger;
use App\Support\ModuleHooks;
use App\Support\WbsMatcher;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use App\Modules\Billing\Imports\RowsImport;
use Maatwebsite\Excel\Facades\Excel;
use App\Models\Project;
use App\Models\Subproject;

class WorkOrderController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        $q = WorkOrder::with(['project:id,name,short_code', 'subproject:id,name', 'vendor:id,name', 'billingCompany:id,name'])
            ->whereHas('project')
            ->withCount('items', 'abstracts')
            ->orderByDesc('id');

        // Vendors only see their own work orders
        if ($user->user_type === 'vendor') {
            $q->where('vendor_id', $user->vendor_id)->whereIn('status', ['validated', 'closed']);
        }

        if ($request->filled('project_id')) $q->where('project_id', $request->project_id);
        if ($request->filled('subproject_id')) $q->where('subproject_id', $request->subproject_id);
        if ($request->filled('vendor_id')) $q->where('vendor_id', $request->vendor_id);
        if ($request->filled('status')) $q->where('status', $request->status);
        if ($request->filled('search')) {
            $s = $request->search;
            $q->where(fn ($w) => $w->where('order_number', 'like', "%{$s}%")
                ->orWhere('reference_number', 'like', "%{$s}%")
                ->orWhereHas('vendor', fn ($vendor) => $vendor->where('name', 'like', "%{$s}%")));
        }

        if ($this->shouldPaginate($request)) {
            return response()->json($this->paginateQuery($request, $q));
        }

        $rows = $q->get();

        // Combined bill totals per work order (many bills → one WO)
        $rows->each(function ($wo) {
            $wo->billed_amount = (float) $wo->abstracts()->sum('gross_amount');
            $wo->net_payable_total = (float) $wo->abstracts()->sum('net_payable');
            $wo->paid_amount = (float) \App\Modules\Billing\Models\Payment::whereHas('abstract', fn ($b) => $b->where('work_order_id', $wo->id))->sum('amount');
            $wo->bill_statuses = $wo->abstracts()->with('approvals.approver:id,name')->latest()->get()->map(fn ($b) => [
                'bill_id' => $b->id, 'abstract_number' => $b->abstract_number, 'status' => $b->status,
                'current_status' => $b->status === 'in_approval' ? 'Pending: '.($b->approvals->firstWhere('status', 'pending')?->approver?->name ?? 'Approver') : ucfirst(str_replace('_', ' ', $b->status)),
                'approvers' => $b->approvals->map(fn ($a) => ['name' => $a->approver?->name, 'status' => $a->status])->values(),
            ])->values();
        });

        return response()->json($rows);
    }

    public function show(Request $request, WorkOrder $workOrder)
    {
        if ($request->user()->user_type === 'vendor' && (int) $workOrder->vendor_id !== (int) $request->user()->vendor_id) {
            abort(403, 'This work order belongs to another vendor.');
        }
        if ($request->user()->user_type === 'vendor' && ! in_array($workOrder->status, ['validated', 'closed'], true)) {
            abort(404);
        }

        $workOrder->load([
            'project:id,name,short_code', 'subproject:id,name', 'vendor', 'billingCompany.client:id,name', 'closedBy:id,name',
            'items' => fn ($q) => $q->orderBy('sr_no'),
            'abstracts' => fn ($q) => $q->orderByDesc('ra_no'),
            'creator:id,name',
        ]);

        // Remaining quantities for the "Create Bill" screen
        $workOrder->items->each(function ($it) {
            $it->approved_qty = round($it->approvedQty(), 3);
            $it->pending_qty = round($it->pendingQty(), 3);
            $it->remaining_qty = round($it->remainingQty(), 3);
            $it->has_bills = $it->billItems()->exists();
        });

        // Combined bills summary on this WO
        $workOrder->billed_amount = (float) $workOrder->abstracts->sum('gross_amount');
        $workOrder->net_payable_total = (float) $workOrder->abstracts->sum('net_payable');
        $workOrder->paid_amount = (float) \App\Modules\Billing\Models\Payment::whereHas('abstract', fn ($b) => $b->where('work_order_id', $workOrder->id))->sum('amount');
        if ($request->user()->user_type !== 'vendor') {
            $workOrder->budget_wbs_summary = $this->workOrderBudgetResult([
                'project_id' => $workOrder->project_id,
                'subproject_id' => $workOrder->subproject_id,
                'items' => $workOrder->items->map(fn ($item) => [
                    'wbs_code' => $item->wbs_code,
                    'amount' => $workOrder->status === 'closed'
                        ? round((float) $item->executed_qty * (float) $item->rate, 2)
                        : $item->amount,
                ])->all(),
            ], $workOrder->id)['summary'];
        }

        return response()->json($workOrder);
    }

    /**
     * Manual creation with BOQ rows.
     * rows: [{wbs_code, description, unit, quantity, rate, retention_percent, gst_percent}]
     */
    public function store(Request $request)
    {
        $data = $this->validatePayload($request);
        $this->assertApprovalConfigured((int) $data['project_id'], isset($data['subproject_id']) ? (int) $data['subproject_id'] : null);
        $this->assertWbsMatchesBudget($data);            // rule: WO WBS must be a sub-code of a budget WBS

        return DB::transaction(function () use ($data, $request) {
            $wo = WorkOrder::create([
                ...collect($data)->except(['items'])->all(),
                'order_number' => $this->generateOrderNumber($data),
                'status' => 'draft',
                'created_by' => $request->user()->id,
                'total_amount' => 0,
            ]);
            $total = $this->writeItems($wo, $data['items']);
            $wo->update(['total_amount' => $total]);

            ActivityLogger::log('work_order.created', "Work order {$wo->order_number} created", $wo);

            return response()->json($wo->load(['items', 'project:id,name', 'subproject:id,name', 'vendor:id,name']), 201);
        });
    }

    private function assertApprovalConfigured(int $projectId, ?int $subprojectId): void
    {
        $flow = null;
        if ($subprojectId) {
            $flow = \App\Modules\Billing\Models\ApprovalFlow::where('project_id', $projectId)
                ->where('subproject_id', $subprojectId)
                ->first();
        }
        if (! $flow) {
            $flow = \App\Modules\Billing\Models\ApprovalFlow::where('project_id', $projectId)
                ->whereNull('subproject_id')
                ->first();
        }

        $configured = $flow && (! ($flow->approval_required ?? true) || $flow->levels()->exists());
        if (! $configured) {
            throw ValidationException::withMessages([
                'subproject_id' => 'Approval sequence is not set for this subproject. Set up Approvers first before creating a Work Order.',
            ]);
        }
    }

    /**
     * Edit a work order. Before applying an edit to a VALIDATED work order the
     * existing (old) WO is re-validated against what has been billed so far:
     *  - quantities on any line can't drop below already-approved + pending qty
     *  - a line with billed quantity can't be removed
     *  - WBS codes must still fall under a budget WBS
     * Existing item ids are preserved so bill history stays linked.
     */
    public function update(Request $request, WorkOrder $workOrder)
    {
        if ($workOrder->status === 'closed') {
            throw ValidationException::withMessages(['status' => 'A closed work order cannot be edited.']);
        }

        $data = $this->validatePayload($request);
        $this->assertWbsMatchesBudget($data, $workOrder->id);
        if ($workOrder->status === 'validated') {
            $budgetError = $this->workOrderBudgetError($data, $workOrder->id);
            if ($budgetError !== null) {
                throw \Illuminate\Validation\ValidationException::withMessages(['items' => $budgetError['message']]);
            }
        }

        // Re-validate the OLD work order before touching it (only meaningful once validated)
        if ($workOrder->status === 'validated') {
            $err = $this->validateAgainstBilled($workOrder, $data['items']);
            if ($err) {
                return response()->json(['message' => $err], 422);
            }
        }

        return DB::transaction(function () use ($data, $workOrder) {
            $workOrder->update(collect($data)->except(['items'])->all());
            if (isset($data['items'])) {
                $total = $this->syncItems($workOrder, $data['items']);
                $workOrder->update(['total_amount' => $total]);
            }
            ActivityLogger::log('work_order.updated', "Work order {$workOrder->order_number} updated", $workOrder);
            return response()->json($workOrder->load('items'));
        });
    }

    /**
     * The old-WO guard used when editing a validated work order.
     * Returns an error string (→ 422) or null when the edit is safe.
     */
    private function validateAgainstBilled(WorkOrder $wo, array $newItems): ?string
    {
        $oldItems = $wo->items()->get()->keyBy('id');
        $seen = [];

        foreach (array_values($newItems) as $i => $it) {
            $id = isset($it['id']) ? (int) $it['id'] : null;
            $qty = (float) ($it['quantity'] ?? 0);

            if ($id && $oldItems->has($id)) {
                $seen[$id] = true;
                $old = $oldItems[$id];
                $billed = $old->approvedQty() + $old->pendingQty();
                if ($billed > 0 && $qty + 0.0001 < $billed) {
                    return sprintf(
                        'Row %d (%s): quantity %s is below already billed %s on the existing work order. Bills were raised against it — increase the quantity or leave it unchanged.',
                        $i + 1, $old->wbs_code ?: mb_strimwidth($old->description, 0, 40, '…'), $qty, round($billed, 3)
                    );
                }
                if ($billed > 0 && (float) ($it['rate'] ?? 0) != (float) $old->rate) {
                    return sprintf(
                        'Row %d (%s): rate cannot change because quantity is already billed against this line.',
                        $i + 1, $old->wbs_code ?: mb_strimwidth($old->description, 0, 40, '…')
                    );
                }
            }
        }

        // Items removed from the payload that carry bill history are not allowed
        foreach ($oldItems as $id => $old) {
            if (! isset($seen[$id]) && $old->billItems()->exists()) {
                return sprintf(
                    'Line "%s" has bills raised against it and cannot be removed from the work order.',
                    $old->wbs_code ?: mb_strimwidth($old->description, 0, 50, '…')
                );
            }
        }

        return null;
    }

    /**
     * Replace BOQ rows on edit while keeping existing item ids (so abstract
     * bill items stay linked). Unmatched items without bills are deleted.
     */
    private function syncItems(WorkOrder $wo, array $items): float
    {
        $oldItems = $wo->items()->get()->keyBy('id');
        $kept = [];
        $total = 0.0;
        $sr = 0;

        foreach (array_values($items) as $it) {
            $sr++;
            $amount = round((float) $it['quantity'] * (float) $it['rate'], 2);
            $total += $amount;
            $payload = [
                'sr_no' => $sr,
                'wbs_code' => $it['wbs_code'] ?? null,
                'description' => $it['description'],
                'unit' => $it['unit'] ?? null,
                'quantity' => $it['quantity'],
                'rate' => $it['rate'],
                'amount' => $amount,
                'retention_percent' => $it['retention_percent'] ?? 0,
                'gst_percent' => $it['gst_percent'] ?? 0,
                'tds_percent' => isset($it['tds_percent']) && $it['tds_percent'] !== '' ? (float) $it['tds_percent'] : null,
            ];

            $id = isset($it['id']) ? (int) $it['id'] : null;
            if ($id && $oldItems->has($id)) {
                $oldItems[$id]->update($payload);
                $kept[$id] = true;
                continue;
            }
            // No id (or unknown id): try matching by wbs+description to preserve linkage
            $match = $oldItems->first(fn ($o) => ! isset($kept[$o->id])
                && (string) $o->wbs_code === (string) ($it['wbs_code'] ?? null)
                && $o->description === $it['description']);
            if ($match) {
                $match->update($payload);
                $kept[$match->id] = true;
                continue;
            }
            $created = WorkOrderItem::create(['work_order_id' => $wo->id] + $payload);
            $kept[$created->id] = true;
        }

        foreach ($oldItems as $id => $old) {
            if (! isset($kept[$id]) && ! $old->billItems()->exists()) {
                $old->delete();
            }
        }

        return round($total, 2);
    }

    /**
     * Upload BOQ from Excel (columns: WBS | Description | Unit | Quantity | Rates | Retention % | GST %).
     */
    public function importBoq(Request $request)
    {
        $data = $request->validate([
            'file' => 'required|file|mimes:xlsx,xls,csv,txt|max:10240',
            'project_id' => 'required|exists:projects,id',
            'subproject_id' => 'required|exists:subprojects,id',
        ]);
        $this->assertSubprojectBelongsToProject($data['project_id'], $data['subproject_id']);

        $rows = Excel::toArray(new RowsImport, $request->file('file'))[0];
        if (count($rows) < 2) {
            return response()->json(['message' => 'The file appears to be empty.'], 422);
        }

        $items = $this->parseBoqRows($rows);
        if (count($items) === 0) {
            return response()->json(['message' => 'No BOQ rows recognised. Expected a header like WBS, Description, Unit, Quantity, Rates, Retention %, GST %.'], 422);
        }

        $this->assertWbsMatchesBudget([
            'project_id' => $data['project_id'],
            'subproject_id' => $data['subproject_id'],
            'items' => $items,
        ]);

        return response()->json(['items' => $items, 'count' => count($items)]);
    }

    public function budgetWbs(Request $request)
    {
        $data = $request->validate([
            'project_id' => 'required|exists:projects,id',
            'subproject_id' => 'required|exists:subprojects,id',
            'work_order_id' => 'nullable|exists:work_orders,id',
        ]);
        $this->assertSubprojectBelongsToProject($data['project_id'], $data['subproject_id']);
        $budgetInputs = $this->workOrderBudgetInputs($data['project_id'], $data['subproject_id'], $data['work_order_id'] ?? null);

        return response()->json([
            'codes' => $this->budgetWbsCodes($data['project_id'], $data['subproject_id']),
            'summary' => BudgetWbsAmountValidator::summarize(
                $budgetInputs['budget_items'],
                $budgetInputs['committed_items'],
                [],
                true,
            ),
        ]);
    }

    private function assertSubprojectBelongsToProject(int|string $projectId, int|string $subprojectId): void
    {
        $belongs = Subproject::query()
            ->where('project_id', $projectId)
            ->whereKey($subprojectId)
            ->exists();
        if (! $belongs) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'subproject_id' => 'The selected subproject does not belong to this project.',
            ]);
        }
    }

    /** Parse a BOQ sheet into item rows (also used by the generic import above). */
    private function parseBoqRows(array $rows): array
    {
        $header = array_map(fn ($h) => strtolower(trim((string) $h)), array_shift($rows));
        $find = function (array $names) use ($header) {
            foreach ($header as $i => $h) {
                foreach ($names as $n) {
                    if ($h === $n || str_contains($h, $n)) return $i;
                }
            }
            return null;
        };

        $iWbs = $find(['wbs']); $iDesc = $find(['description', 'desc']); $iUnit = $find(['unit']);
        $iQty = $find(['quantity', 'qty']); $iRate = $find(['rate']);
        $iRet = $find(['retention']); $iGst = $find(['gst']); $iTds = $find(['tds', 'tds %', 'tds_percent', 'tds percent']);

        $items = [];
        foreach ($rows as $r) {
            $desc = trim((string) ($iDesc !== null ? ($r[$iDesc] ?? '') : ''));
            $wbs = trim((string) ($iWbs !== null ? ($r[$iWbs] ?? '') : ''));
            if ($desc === '' && $wbs === '') continue;

            // Section headings (e.g. "MASONRY WORK") have no WBS / qty — skip them
            $qty = $iQty !== null ? $this->num($r[$iQty] ?? 0) : 0;
            $rate = $iRate !== null ? $this->num($r[$iRate] ?? 0) : 0;
            if ($qty <= 0 && $rate <= 0 && $wbs === '') continue;

            $ret = $this->parsePercent($iRet !== null ? ($r[$iRet] ?? 0) : 0);
            $gst = $this->parsePercent($iGst !== null ? ($r[$iGst] ?? 0) : 0);
            $tds = $iTds !== null && trim((string) ($r[$iTds] ?? '')) !== '' ? $this->parsePercent($r[$iTds]) : null;

            $items[] = [
                'wbs_code' => $wbs ?: null,
                'description' => $desc,
                'unit' => $iUnit !== null ? (trim((string) ($r[$iUnit] ?? '')) ?: null) : null,
                'quantity' => $qty,
                'rate' => $rate,
                'retention_percent' => $ret,
                'gst_percent' => $gst,
                'tds_percent' => $tds,
            ];
        }
        return $items;
    }

    /** Validate / un-validate. Validating re-runs the WBS-vs-budget rule. */
    public function setStatus(Request $request, WorkOrder $workOrder)
    {
        if ($workOrder->status === 'closed') {
            throw ValidationException::withMessages(['status' => 'A closed work order cannot be reopened or changed.']);
        }

        $data = $request->validate([
            'status' => 'required|in:draft,validated,rejected',
            'remarks' => 'nullable|string|max:500',
        ]);
        if ($workOrder->status === 'validated' && $data['status'] !== 'validated') {
            throw ValidationException::withMessages([
                'status' => 'A validated work order must be closed to record its used amount and release the remaining budget.',
            ]);
        }

        if ($data['status'] === 'validated') {
            if ($workOrder->items()->count() === 0) {
                return response()->json(['message' => 'Cannot validate a work order without BOQ items.'], 422);
            }
            // Re-validate before validating: WBS must match budget heads
            $check = $this->assertWbsMatchesBudget([
                'project_id' => $workOrder->project_id,
                'subproject_id' => $workOrder->subproject_id,
                'items' => $workOrder->items()->get(['wbs_code'])->map(fn ($i) => ['wbs_code' => $i->wbs_code])->all(),
            ], $workOrder->id, true);
            if ($check !== null) {
                return $check;
            }

            $budgetError = $this->workOrderBudgetError([
                'project_id' => $workOrder->project_id,
                'subproject_id' => $workOrder->subproject_id,
                'items' => $workOrder->items()->get(['wbs_code', 'amount'])->toArray(),
            ], $workOrder->id);
            if ($budgetError !== null) {
                return response()->json($budgetError, 422);
            }
        }

        $workOrder->update(['status' => $data['status']]);
        $logAction = match ($data['status']) {
            'validated' => 'validated',
            'rejected' => 'rejected',
            default => 'unvalidated',
        };
        $logText = match ($data['status']) {
            'validated' => 'validated',
            'rejected' => 'rejected'.(! empty($data['remarks']) ? " ({$data['remarks']})" : ''),
            default => 'moved to draft',
        };
        ActivityLogger::log('work_order.' . $logAction, "Work order {$workOrder->order_number} {$logText}", $workOrder);
        return response()->json($workOrder);
    }

    public function close(Request $request, WorkOrder $workOrder)
    {
        $data = $request->validate([
            'items' => 'sometimes|array|min:1',
            'items.*.work_order_item_id' => 'required_with:items|integer',
            'items.*.executed_quantity' => 'required_with:items|numeric|min:0',
        ]);

        return DB::transaction(function () use ($request, $workOrder, $data) {
            $lockedWorkOrder = WorkOrder::query()->lockForUpdate()->findOrFail($workOrder->id);

            if ($lockedWorkOrder->status !== 'validated') {
                throw ValidationException::withMessages(['status' => 'Only a validated work order can be closed.']);
            }

            if ($lockedWorkOrder->abstracts()->where('status', '!=', 'approved')->exists()) {
                throw ValidationException::withMessages([
                    'abstracts' => 'Approve or remove all outstanding abstracts before closing this work order.',
                ]);
            }

            $items = $lockedWorkOrder->items()->lockForUpdate()->get();
            $submittedItems = collect($data['items'] ?? []);
            if ($submittedItems->isNotEmpty()) {
                $submittedIds = $submittedItems->pluck('work_order_item_id');
                $expectedIds = $items->pluck('id');
                if ($submittedIds->count() !== $submittedIds->unique()->count()
                    || $submittedIds->sort()->values()->all() !== $expectedIds->sort()->values()->all()) {
                    throw ValidationException::withMessages([
                        'items' => 'Enter a final executed quantity for every work order line.',
                    ]);
                }
            }

            $submittedById = $submittedItems->keyBy('work_order_item_id');
            $usedAmount = 0.0;
            $releasedAmount = 0.0;
            foreach ($items as $item) {
                $approvedQuantity = $item->approvedQty();
                $executedQuantity = $submittedItems->isEmpty()
                    ? $approvedQuantity
                    : (float) $submittedById[$item->id]['executed_quantity'];
                if ($executedQuantity + 0.0001 < $approvedQuantity) {
                    throw ValidationException::withMessages([
                        'items' => "Final executed quantity for {$item->description} cannot be below the approved abstract quantity.",
                    ]);
                }
                if ($executedQuantity > (float) $item->quantity + 0.0001) {
                    throw ValidationException::withMessages([
                        'items' => "Final executed quantity for {$item->description} cannot exceed the work order quantity.",
                    ]);
                }

                $executedQuantity = min((float) $item->quantity, round($executedQuantity, 3));
                $usedLineAmount = round($executedQuantity * (float) $item->rate, 2);
                $usedAmount += $usedLineAmount;
                $releasedAmount += max(0, (float) $item->amount - $usedLineAmount);
                $item->update(['executed_qty' => $executedQuantity]);
            }
            $usedAmount = round($usedAmount, 2);
            $releasedAmount = round($releasedAmount, 2);

            $lockedWorkOrder->update([
                'status' => 'closed',
                'closed_at' => now(),
                'closed_by' => $request->user()->id,
            ]);

            ActivityLogger::log(
                'work_order.closed',
                "Work order {$lockedWorkOrder->order_number} closed; ₹".number_format($releasedAmount, 2).' released to WBS.',
                $lockedWorkOrder,
                ['used_amount' => $usedAmount, 'released_amount' => $releasedAmount]
            );

            return response()->json([
                'work_order' => $lockedWorkOrder->fresh(['closedBy:id,name']),
                'used_amount' => $usedAmount,
                'released_amount' => $releasedAmount,
            ]);
        });
    }

    public function destroy(Request $request, WorkOrder $workOrder)
    {
        abort_if($request->user()->user_type === 'vendor', 403, 'Vendors cannot delete work orders.');

        if ($workOrder->status === 'closed') {
            throw ValidationException::withMessages(['status' => 'A closed work order cannot be deleted.']);
        }

        if ($workOrder->abstracts()->exists()) {
            return response()->json(['message' => 'This work order has an abstract or bill and cannot be deleted.'], 422);
        }
        $workOrder->delete();
        ActivityLogger::log('work_order.deleted', "Work order {$workOrder->order_number} deleted", $workOrder);
        return response()->json(['message' => 'Work order deleted']);
    }

    /**
     * Rule (item 3): a work order's WBS must be a sub-code of a budget WBS
     * (budget `PLN-0001-Bldg-1` → WO `PLN-0001-Bldg-1.1`, `…-1.2`, `…-1.1.1`).
     * Budget WBS pool = every budget item's wbs_code on the same project + tower.
     * Returns a 422 JSON response when violated, or null when OK.
     */
    private function assertWbsMatchesBudget(array $data, ?int $ignoreWoId = null, bool $returnResponse = false): ?\Illuminate\Http\JsonResponse
    {
        $budgetCodes = $this->budgetWbsCodes($data['project_id'], $data['subproject_id']);

        if (count($budgetCodes) === 0) {
            $message = 'No budget WBS codes exist for this project/subproject. Create a budget with WBS codes first before creating or importing a work order.';
            if ($returnResponse) {
                return response()->json(['message' => $message, 'violations' => []], 422);
            }
            throw \Illuminate\Validation\ValidationException::withMessages(['items' => $message]);
        }

        $woCodes = collect($data['items'] ?? [])->pluck('wbs_code')->values()->all();
        $blankViolations = [];
        foreach ($woCodes as $i => $raw) {
            if (trim((string) $raw) === '') {
                $blankViolations[] = ['row' => $i + 1, 'wbs' => '(blank)'];
            }
        }
        $res = WbsMatcher::validate($woCodes, $budgetCodes);
        if (count($blankViolations) > 0) {
            $res['ok'] = false;
            $res['violations'] = array_merge($blankViolations, $res['violations']);
        }

        if ($res['ok']) {
            return null;
        }

        $message = WbsMatcher::message($res['violations'], $budgetCodes);
        if ($returnResponse) {
            return response()->json(['message' => $message, 'violations' => $res['violations']], 422);
        }
        throw \Illuminate\Validation\ValidationException::withMessages(['items' => $message]);
    }

    private function budgetWbsCodes(int|string $projectId, int|string $subprojectId): array
    {
        return BudgetItem::query()
            ->whereHas('budget', fn ($q) => $q->where('project_id', $projectId)->where('subproject_id', $subprojectId)->where('status', 'validated'))
            ->whereNotNull('wbs_code')
            ->pluck('wbs_code')
            ->all();
    }

    private function workOrderBudgetResult(array $data, ?int $ignoreWoId = null): array
    {
        $budgetInputs = $this->workOrderBudgetInputs($data['project_id'], $data['subproject_id'], $ignoreWoId);
        $workOrderItems = collect($data['items'] ?? [])->map(fn ($item) => [
            'wbs_code' => $item['wbs_code'] ?? null,
            'amount' => isset($item['quantity'], $item['rate'])
                ? round((float) $item['quantity'] * (float) $item['rate'], 2)
                : (float) ($item['amount'] ?? 0),
        ])->all();

        return BudgetWbsAmountValidator::validate(
            $budgetInputs['budget_items'],
            $budgetInputs['committed_items'],
            $workOrderItems,
        );
    }

    private function workOrderBudgetInputs(int|string $projectId, int|string $subprojectId, ?int $ignoreWoId = null): array
    {
        $scope = fn ($query) => $query->where('project_id', $projectId)
            ->where('subproject_id', $subprojectId);
        $budgetItems = BudgetItem::query()
            ->whereHas('budget', fn ($query) => $scope($query)->where('status', 'validated'))
            ->whereNotNull('wbs_code')
            ->get(['wbs_code', 'amount'])
            ->toArray();
        $committedWorkOrderItems = WorkOrderBudgetCommitments::forScope($projectId, $subprojectId, $ignoreWoId);
        $committedPurchaseOrderItems = ModuleHooks::run(
            'purchase_orders.validated_items_for_budget',
            ['project_id' => $projectId, 'subproject_id' => $subprojectId],
            ['rows' => []],
        )['rows'] ?? [];
        return [
            'budget_items' => $budgetItems,
            'committed_items' => array_merge($committedWorkOrderItems, $committedPurchaseOrderItems),
        ];
    }

    private function workOrderBudgetError(array $data, ?int $ignoreWoId = null): ?array
    {
        $result = $this->workOrderBudgetResult($data, $ignoreWoId);
        if ($result['ok']) {
            return null;
        }

        $message = collect($result['violations'])->map(fn ($violation) => sprintf(
            'WBS budget head %s: this work order would commit ₹%s, exceeding the budget amount of ₹%s (₹%s already committed).',
            $violation['wbs_code'],
            number_format($violation['total_amount'], 2),
            number_format($violation['budget_amount'], 2),
            number_format($violation['committed_amount'], 2),
        ))->implode(' ');

        return ['message' => $message, 'violations' => $result['violations']];
    }

    private function validatePayload(Request $request): array
    {
        $data = $request->validate([
            'project_id' => 'required|exists:projects,id',
            'subproject_id' => 'required|exists:subprojects,id',
            'billing_company_id' => 'nullable|exists:billing_companies,id',
            'vendor_id' => 'required|exists:vendors,id',
            'category' => 'required|in:contractor,consultant',
            'category_type' => 'required|in:material,labour,material_labour',
            'reference_number' => 'nullable|string|max:100',
            'order_date' => 'required|date',
            'expected_date' => 'nullable|date|after_or_equal:order_date',
            'min_billing_limit' => 'nullable|numeric|min:0',
            'billing_cycle' => 'nullable|string|max:100',
            'payment_duration' => 'nullable|string|max:100',
            'retention_percent' => 'nullable|numeric|min:0|max:100',
            'items' => 'required|array|min:1',
            'items.*.id' => 'nullable|integer',
            'items.*.wbs_code' => 'nullable|string|max:100',
            'items.*.description' => 'required|string',
            'items.*.unit' => 'nullable|string|max:30',
            'items.*.quantity' => 'required|numeric|min:0',
            'items.*.rate' => 'required|numeric|min:0',
            'items.*.retention_percent' => 'nullable|numeric|min:0|max:100',
            'items.*.gst_percent' => 'nullable|numeric|min:0|max:100',
            'items.*.tds_percent' => 'nullable|numeric|min:0|max:100',
        ]);
        $this->assertSubprojectBelongsToProject($data['project_id'], $data['subproject_id']);

        return $data;
    }

    private function writeItems(WorkOrder $wo, array $items): float
    {
        $total = 0.0;
        foreach (array_values($items) as $i => $it) {
            $amount = round((float) $it['quantity'] * (float) $it['rate'], 2);
            $total += $amount;
            WorkOrderItem::create([
                'work_order_id' => $wo->id, 'sr_no' => $i + 1,
                'wbs_code' => $it['wbs_code'] ?? null,
                'description' => $it['description'],
                'unit' => $it['unit'] ?? null,
                'quantity' => $it['quantity'], 'rate' => $it['rate'], 'amount' => $amount,
                'retention_percent' => $it['retention_percent'] ?? 0,
                'gst_percent' => $it['gst_percent'] ?? 0,
                'tds_percent' => isset($it['tds_percent']) && $it['tds_percent'] !== '' ? (float) $it['tds_percent'] : null,
            ]);
        }
        return round($total, 2);
    }

    private function generateOrderNumber(array $data): string
    {
        $project = Project::find($data['project_id']);
        $sub = Subproject::find($data['subproject_id']);
        $prefix = $project?->short_code ?? 'WO';
        $year = now()->format('y').'-'.now()->addYear()->format('y');
        $count = WorkOrder::where('project_id', $data['project_id'])->where('subproject_id', $data['subproject_id'])->count() + 1;
        $tower = strtoupper(preg_replace('/[^A-Za-z0-9]+/', '-', $sub?->name ?? 'Tower'));
        return sprintf('%s/WO/WRKC/%s/%s/M/%d', $prefix, $year, $tower, $count);
    }

    private function parsePercent($v): float
    {
        if (is_numeric($v)) return (float) $v;
        $clean = preg_replace('/[^0-9.\-]/', '', str_replace(',', '', (string) $v));
        return is_numeric($clean) ? (float) $clean : 0.0;
    }

    private function num($v): float
    {
        if (is_numeric($v)) return (float) $v;
        $clean = preg_replace('/[^0-9.\-]/', '', str_replace(',', '', (string) $v));
        return is_numeric($clean) ? (float) $clean : 0.0;
    }
}
