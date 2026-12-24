<?php

namespace App\Modules\Purchase\Support;

use App\Modules\Purchase\Models\PurchaseOrderItem;

class PurchaseOrderBudgetCommitments
{
    public static function forScope(int|string $projectId, int|string|null $subprojectId = null): array
    {
        return PurchaseOrderItem::query()
            ->whereHas('purchaseOrder', fn ($query) => $query
                ->where('project_id', $projectId)
                ->when($subprojectId !== null, fn ($scope) => $scope->where('subproject_id', $subprojectId))
                ->whereIn('status', ['validated', 'closed']))
            ->with('purchaseOrder:id,status')
            ->get(['id', 'purchase_order_id', 'wbs_code', 'amount', 'rate', 'used_quantity'])
            ->map(fn ($item) => [
                'wbs_code' => $item->wbs_code,
                'amount' => $item->purchaseOrder->status === 'closed'
                    ? round((float) $item->used_quantity * (float) $item->rate, 2)
                    : (float) $item->amount,
            ])
            ->all();
    }
}
