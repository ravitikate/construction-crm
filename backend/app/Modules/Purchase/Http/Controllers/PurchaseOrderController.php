<?php

namespace App\Modules\Purchase\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Project;
use App\Models\Subproject;
use App\Modules\Purchase\Models\PurchaseOrder;
use App\Modules\Purchase\Models\PurchaseOrderItem;
use App\Services\ActivityLogger;
use App\Support\ModuleHooks;
use App\Support\WbsMatcher;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PurchaseOrderController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        $q = PurchaseOrder::with(['project:id,name,short_code', 'subproject:id,name', 'vendor:id,name', 'billingCompany:id,name'])
            ->whereHas('project')
            ->withCount('items')
            ->orderByDesc('id');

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

        return response()->json($q->get());
    }

    public function show(Request $request, PurchaseOrder $purchaseOrder)
    {
        if ($request->user()->user_type === 'vendor' && (int) $purchaseOrder->vendor_id !== (int) $request->user()->vendor_id) {
            abort(403, 'This purchase order belongs to another vendor.');
        }
        if ($request->user()->user_type === 'vendor' && ! in_array($purchaseOrder->status, ['validated', 'closed'], true)) {
            abort(404);
        }

        $purchaseOrder->load([
            'project:id,name,short_code,location', 'subproject:id,name', 'vendor', 'billingCompany.client:id,name',
            'items' => fn ($q) => $q->orderBy('sr_no'), 'creator:id,name', 'closedBy:id,name',
        ]);

        return response()->json($purchaseOrder);
    }

    public function store(Request $request)
    {
        $data = $this->validatePayload($request);
        $this->assertApprovalConfigured((int) $data['project_id'], isset($data['subproject_id']) ? (int) $data['subproject_id'] : null);
        $this->assertWbsMatchesBudget($data);

        return DB::transaction(function () use ($data, $request) {
            $po = PurchaseOrder::create([
                ...collect($data)->except(['items'])->all(),
                'order_number' => $this->generateOrderNumber($data),
                'status' => 'draft',
                'created_by' => $request->user()->id,
                'total_amount' => 0,
            ]);
            $total = $this->writeItems($po, $data['items']);
            $po->update(['total_amount' => $total]);

            ActivityLogger::log('purchase_order.created', "Purchase order {$po->order_number} created", ['type' => 'PurchaseOrder', 'id' => $po->id]);

            return response()->json($po->load(['items', 'project:id,name', 'subproject:id,name', 'vendor:id,name']), 201);
        });
    }

    private function assertApprovalConfigured(int $projectId, ?int $subprojectId): void
    {
        if (! \Illuminate\Support\Facades\Schema::hasTable('approval_flows') || ! \Illuminate\Support\Facades\Schema::hasTable('approval_levels')) {
            return;
        }
        $flow = null;
        if ($subprojectId) {
            $flow = DB::table('approval_flows')
                ->where('project_id', $projectId)
                ->where('subproject_id', $subprojectId)
                ->first(['id', 'approval_required']);
        }
        if (! $flow) {
            $flow = DB::table('approval_flows')
                ->where('project_id', $projectId)
                ->whereNull('subproject_id')
                ->first(['id', 'approval_required']);
        }

        $configured = $flow && (! ($flow->approval_required ?? true) || DB::table('approval_levels')->where('approval_flow_id', $flow->id)->exists());
        if (! $configured) {
            throw ValidationException::withMessages([
                'subproject_id' => 'Approval sequence is not set for this subproject. Set up Approvers first before creating a Purchase Order.',
            ]);
        }
    }

    public function update(Request $request, PurchaseOrder $purchaseOrder)
    {
        if ($purchaseOrder->status === 'closed') {
            throw ValidationException::withMessages(['status' => 'A closed purchase order cannot be edited.']);
        }

        $data = $this->validatePayload($request);
        $this->assertWbsMatchesBudget($data);

        return DB::transaction(function () use ($data, $purchaseOrder) {
            $purchaseOrder->update(collect($data)->except(['items'])->all());
            if (isset($data['items'])) {
                $purchaseOrder->items()->delete();
                $total = $this->writeItems($purchaseOrder, $data['items']);
                $purchaseOrder->update(['total_amount' => $total]);
            }
            ActivityLogger::log('purchase_order.updated', "Purchase order {$purchaseOrder->order_number} updated", ['type' => 'PurchaseOrder', 'id' => $purchaseOrder->id]);
            return response()->json($purchaseOrder->load('items'));
        });
    }

    /** Validate / un-validate / cancel. Validating re-runs the WBS-vs-budget rule. */
    public function setStatus(Request $request, PurchaseOrder $purchaseOrder)
    {
        if ($purchaseOrder->status === 'closed') {
            throw ValidationException::withMessages(['status' => 'A closed purchase order cannot be reopened or changed.']);
        }

        $data = $request->validate(['status' => 'required|in:draft,validated,cancelled']);
        if ($purchaseOrder->status === 'validated' && $data['status'] !== 'validated') {
            throw ValidationException::withMessages([
                'status' => 'A validated purchase order must be closed to record used quantities and release the remaining budget.',
            ]);
        }

        if ($data['status'] === 'validated') {
            if ($purchaseOrder->items()->count() === 0) {
                return response()->json(['message' => 'Cannot validate a purchase order without items.'], 422);
            }
            $budgetCodes = $this->budgetCodes($purchaseOrder->project_id, $purchaseOrder->subproject_id);
            $res = WbsMatcher::validate($purchaseOrder->items()->pluck('wbs_code')->all(), $budgetCodes);
            if (! $res['ok']) {
                return response()->json(['message' => WbsMatcher::message($res['violations'], $budgetCodes), 'violations' => $res['violations']], 422);
            }
        }

        $purchaseOrder->update(['status' => $data['status']]);
        ActivityLogger::log('purchase_order.status', "Purchase order {$purchaseOrder->order_number} → {$data['status']}", ['type' => 'PurchaseOrder', 'id' => $purchaseOrder->id]);
        return response()->json($purchaseOrder);
    }

    public function close(Request $request, PurchaseOrder $purchaseOrder)
    {
        $data = $request->validate([
            'items' => 'required|array|min:1',
            'items.*.purchase_order_item_id' => 'required|integer',
            'items.*.used_quantity' => 'required|numeric|min:0',
        ]);

        return DB::transaction(function () use ($request, $purchaseOrder, $data) {
            $lockedOrder = PurchaseOrder::query()->lockForUpdate()->findOrFail($purchaseOrder->id);
            if ($lockedOrder->status !== 'validated') {
                throw ValidationException::withMessages(['status' => 'Only a validated purchase order can be closed.']);
            }

            $items = $lockedOrder->items()->lockForUpdate()->get();
            $submittedItems = collect($data['items']);
            $submittedIds = $submittedItems->pluck('purchase_order_item_id');
            $expectedIds = $items->pluck('id');
            if ($submittedIds->count() !== $submittedIds->unique()->count()
                || $submittedIds->sort()->values()->all() !== $expectedIds->sort()->values()->all()) {
                throw ValidationException::withMessages([
                    'items' => 'Enter a final used quantity for every purchase order line.',
                ]);
            }

            $submittedById = $submittedItems->keyBy('purchase_order_item_id');
            $usedAmount = 0.0;
            $releasedAmount = 0.0;
            foreach ($items as $item) {
                $usedQuantity = (float) $submittedById[$item->id]['used_quantity'];
                if ($usedQuantity > (float) $item->quantity + 0.0001) {
                    throw ValidationException::withMessages([
                        'items' => "Used quantity for {$item->description} cannot exceed the ordered quantity.",
                    ]);
                }

                $usedQuantity = min((float) $item->quantity, round($usedQuantity, 3));
                $usedLineAmount = round($usedQuantity * (float) $item->rate, 2);
                $usedAmount += $usedLineAmount;
                $releasedAmount += max(0, (float) $item->amount - $usedLineAmount);
                $item->update(['used_quantity' => $usedQuantity]);
            }
            $usedAmount = round($usedAmount, 2);
            $releasedAmount = round($releasedAmount, 2);

            $lockedOrder->update([
                'status' => 'closed',
                'closed_at' => now(),
                'closed_by' => $request->user()->id,
            ]);

            ActivityLogger::log(
                'purchase_order.closed',
                "Purchase order {$lockedOrder->order_number} closed; ₹".number_format($releasedAmount, 2).' released to WBS.',
                ['type' => 'PurchaseOrder', 'id' => $lockedOrder->id],
                ['used_amount' => $usedAmount, 'released_amount' => $releasedAmount]
            );

            return response()->json([
                'purchase_order' => $lockedOrder->fresh(['items', 'closedBy:id,name']),
                'used_amount' => $usedAmount,
                'released_amount' => $releasedAmount,
            ]);
        });
    }

    public function destroy(Request $request, PurchaseOrder $purchaseOrder)
    {
        abort_if($request->user()->user_type === 'vendor', 403, 'Vendors cannot delete purchase orders.');

        if ($purchaseOrder->status === 'closed') {
            throw ValidationException::withMessages(['status' => 'A closed purchase order cannot be deleted.']);
        }

        $purchaseOrder->delete();
        ActivityLogger::log('purchase_order.deleted', "Purchase order {$purchaseOrder->order_number} deleted", ['type' => 'PurchaseOrder', 'id' => $purchaseOrder->id]);
        return response()->json(['message' => 'Purchase order deleted']);
    }

    /** POST /purchase-orders/parse — preview rows from an Excel BOQ sheet (same columns as WO). */
    public function parse(Request $request)
    {
        $request->validate(['file' => 'required|file|mimes:xlsx,xls,csv,txt|max:10240']);

        $rows = \Maatwebsite\Excel\Facades\Excel::toArray(new \App\Modules\Purchase\Support\RowsImport, $request->file('file'))[0] ?? [];
        if (count($rows) < 2) {
            return response()->json(['message' => 'The file appears to be empty.'], 422);
        }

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
        $iRet = $find(['retention']); $iGst = $find(['gst']);
        if ($iDesc === null) {
            return response()->json(['message' => 'Header row not recognised. Expected: WBS, Description, Unit, Quantity, Rates, Retention %, GST %.'], 422);
        }

        $num = function ($v) {
            if (is_numeric($v)) return (float) $v;
            $clean = preg_replace('/[^0-9.\-]/', '', str_replace(',', '', (string) $v));
            return is_numeric($clean) ? (float) $clean : 0.0;
        };

        $items = [];
        foreach ($rows as $r) {
            $desc = trim((string) ($r[$iDesc] ?? ''));
            $wbs = trim((string) ($iWbs !== null ? ($r[$iWbs] ?? '') : ''));
            if ($desc === '' && $wbs === '') continue;
            $qty = $iQty !== null ? $num($r[$iQty] ?? 0) : 0;
            $rate = $iRate !== null ? $num($r[$iRate] ?? 0) : 0;
            if ($qty <= 0 && $rate <= 0 && $wbs === '') continue;
            $items[] = [
                'wbs_code' => $wbs ?: null,
                'description' => $desc,
                'unit' => $iUnit !== null ? (trim((string) ($r[$iUnit] ?? '')) ?: null) : null,
                'quantity' => $qty, 'rate' => $rate,
                'retention_percent' => $iRet !== null ? $num($r[$iRet] ?? 0) : 0,
                'gst_percent' => $iGst !== null ? $num($r[$iGst] ?? 0) : 0,
            ];
        }
        if (count($items) === 0) {
            return response()->json(['message' => 'No rows recognised in the file.'], 422);
        }

        return response()->json(['items' => $items, 'count' => count($items)]);
    }

    /** Budget head WBS codes available for this project+tower (dropdown helper). */
    public function wbsOptions(Request $request)
    {
        $request->validate(['project_id' => 'required|exists:projects,id', 'subproject_id' => 'required|exists:subprojects,id']);
        $codes = $this->budgetCodes((int) $request->project_id, (int) $request->subproject_id);
        return response()->json(['codes' => $codes]);
    }

    /**
     * Budget WBS pool for this project+tower. Read through a hook registered by
     * the Billing module (so the PO module has no hard dependency on it).
     */
    private function budgetCodes(int $projectId, int $subprojectId): array
    {
        return ModuleHooks::run('billing.budget_wbs_codes', ['project_id' => $projectId, 'subproject_id' => $subprojectId], ['codes' => []])['codes'] ?? [];
    }

    private function assertWbsMatchesBudget(array $data): void
    {
        $budgetCodes = $this->budgetCodes($data['project_id'], $data['subproject_id']);
        $res = WbsMatcher::validate(collect($data['items'] ?? [])->pluck('wbs_code')->filter()->values()->all(), $budgetCodes);
        if (! $res['ok']) {
            throw \Illuminate\Validation\ValidationException::withMessages(['items' => WbsMatcher::message($res['violations'], $budgetCodes)]);
        }
    }

    private function validatePayload(Request $request): array
    {
        return $request->validate([
            'project_id' => 'required|exists:projects,id',
            'subproject_id' => 'required|exists:subprojects,id',
            'billing_company_id' => 'nullable|exists:billing_companies,id',
            'vendor_id' => 'required|exists:vendors,id',
            'category' => 'required|in:material,service,works,contractor,consultant',
            'category_type' => 'required|in:material,labour,material_labour,service',
            'reference_number' => 'nullable|string|max:100',
            'order_date' => 'required|date',
            'expected_date' => 'nullable|date|after_or_equal:order_date',
            'min_billing_limit' => 'nullable|numeric|min:0',
            'billing_cycle' => 'nullable|string|max:100',
            'payment_duration' => 'nullable|string|max:100',
            'retention_percent' => 'nullable|numeric|min:0|max:100',
            'notes' => 'nullable|string',
            'items' => 'required|array|min:1',
            'items.*.wbs_code' => 'nullable|string|max:100',
            'items.*.description' => 'required|string',
            'items.*.unit' => 'nullable|string|max:30',
            'items.*.quantity' => 'required|numeric|min:0',
            'items.*.rate' => 'required|numeric|min:0',
            'items.*.retention_percent' => 'nullable|numeric|min:0|max:100',
            'items.*.gst_percent' => 'nullable|numeric|min:0|max:100',
        ]);
    }

    private function writeItems(PurchaseOrder $po, array $items): float
    {
        $total = 0.0;
        foreach (array_values($items) as $i => $it) {
            $amount = round((float) $it['quantity'] * (float) $it['rate'], 2);
            $total += $amount;
            PurchaseOrderItem::create([
                'purchase_order_id' => $po->id, 'sr_no' => $i + 1,
                'wbs_code' => $it['wbs_code'] ?? null,
                'description' => $it['description'],
                'unit' => $it['unit'] ?? null,
                'quantity' => $it['quantity'], 'rate' => $it['rate'], 'amount' => $amount,
                'retention_percent' => $it['retention_percent'] ?? 0,
                'gst_percent' => $it['gst_percent'] ?? 0,
            ]);
        }
        return round($total, 2);
    }

    private function generateOrderNumber(array $data): string
    {
        $project = Project::find($data['project_id']);
        $sub = Subproject::find($data['subproject_id']);
        $prefix = $project?->short_code ?? 'PO';
        $year = now()->format('y').'-'.now()->addYear()->format('y');
        $count = PurchaseOrder::where('project_id', $data['project_id'])->where('subproject_id', $data['subproject_id'])->count() + 1;
        $tower = strtoupper(preg_replace('/[^A-Za-z0-9]+/', '-', $sub?->name ?? 'Tower'));
        return sprintf('%s/PO/%s/%s/%d', $prefix, $year, $tower, $count);
    }
}
