<?php

namespace App\Modules\Billing\Support;

use App\Modules\Billing\Models\WorkOrder;
use App\Modules\Billing\Models\WorkOrderItem;

class WorkOrderBudgetCommitments
{
    public static function forScope(int|string $projectId, int|string|null $subprojectId = null, ?int $ignoreWorkOrderId = null): array
    {
        $workOrders = WorkOrder::query()
            ->where('project_id', $projectId)
            ->when($subprojectId !== null, fn ($query) => $query->where('subproject_id', $subprojectId))
            ->whereIn('status', ['validated', 'closed'])
            ->when($ignoreWorkOrderId, fn ($query) => $query->where('id', '!=', $ignoreWorkOrderId))
            ->get(['id', 'status']);

        if ($workOrders->isEmpty()) {
            return [];
        }

        $items = WorkOrderItem::query()
            ->whereIn('work_order_id', $workOrders->pluck('id'))
            ->get(['id', 'work_order_id', 'wbs_code', 'amount', 'rate', 'executed_qty']);
        $statusesByOrder = $workOrders->pluck('status', 'id');

        return $items->map(fn ($item) => [
            'wbs_code' => $item->wbs_code,
            'amount' => $statusesByOrder[$item->work_order_id] === 'closed'
                ? round((float) $item->executed_qty * (float) $item->rate, 2)
                : (float) $item->amount,
        ])->filter(fn ($item) => $item['amount'] > 0)->values()->all();
    }
}
