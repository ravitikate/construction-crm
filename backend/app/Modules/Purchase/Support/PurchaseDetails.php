<?php

namespace App\Modules\Purchase\Support;

use App\Modules\Purchase\Models\PurchaseOrder;

/**
 * Read-side helpers the Billing details builder calls through hooks.
 */
class PurchaseDetails
{
    /** PO item rows (wbs_code, amount) for a project / tower — feeds the budget-heads table. */
    public static function itemsForDetails(array $p): array
    {
        return [
            'project_id' => $p['project_id'],
            'subproject_id' => $p['subproject_id'] ?? null,
            'rows' => PurchaseOrderBudgetCommitments::forScope($p['project_id'], $p['subproject_id'] ?? null),
        ];
    }

    /** Full PO rows + combined billed amount per PO (billed via `purchase_orders.bill_totals` hook from Billing). */
    public static function detailsRows(array $p): array
    {
        $pos = PurchaseOrder::with(['vendor:id,name', 'subproject:id,name'])
            ->where('project_id', $p['project_id'])
            ->when($p['subproject_id'] ?? null, fn ($q) => $q->where('subproject_id', $p['subproject_id']))
            ->orderByDesc('id')->get();

        $rows = $pos->map(fn ($po) => [
            'id' => $po->id, 'order_number' => $po->order_number,
            'vendor' => $po->vendor?->name, 'subproject' => $po->subproject?->name,
            'order_date' => optional($po->order_date)->format('Y-m-d'), 'status' => $po->status,
            'total_amount' => (float) $po->total_amount,
        ])->values()->all();

        return ['project_id' => $p['project_id'], 'subproject_id' => $p['subproject_id'] ?? null, 'rows' => $rows];
    }
}
