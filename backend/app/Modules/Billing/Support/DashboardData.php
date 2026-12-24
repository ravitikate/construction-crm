<?php

namespace App\Modules\Billing\Support;

use App\Models\User;
use App\Modules\Billing\Models\AbstractApproval;
use App\Modules\Billing\Models\AbstractBill;
use App\Modules\Billing\Models\Budget;
use App\Modules\Billing\Models\Payment;
use App\Modules\Billing\Models\WorkOrder;

/**
 * Everything the billing module contributes to the core dashboard.
 * Registered into core via ModuleHooks by BillingServiceProvider — core has
 * no compile-time dependency on any of this.
 */
class DashboardData
{
    /** Merge billing counters into the core stats array. */
    public static function stats(array $stats, ?User $user = null): array
    {
        $pendingForMe = $user ? self::pendingQuery($user)->count() : 0;

        return array_merge($stats, [
            'budgets' => Budget::where('status', '!=', 'superseded')->count(),
            'budget_value' => (float) Budget::where('status', 'validated')->sum('total_amount'),
            'work_orders' => WorkOrder::count(),
            'work_order_value' => (float) WorkOrder::where('status', 'validated')->sum('total_amount'),
            'bills_total' => AbstractBill::count(),
            'bills_in_approval' => AbstractBill::where('status', 'in_approval')->count(),
            'bills_approved' => AbstractBill::where('status', 'approved')->count(),
            'bills_rejected' => AbstractBill::where('status', 'rejected')->count(),
            'net_payable' => (float) AbstractBill::where('status', 'approved')->sum('net_payable'),
            'paid_amount' => (float) Payment::sum('amount'),
            'pending_approvals' => $pendingForMe,
        ]);
    }

    public static function pendingApprovals(User $user): array
    {
        return self::pendingQuery($user)->get()->map(fn ($a) => [
            'abstract_id' => $a->abstract_bill_id,
            'abstract_number' => $a->abstract->abstract_number,
            'ra_no' => $a->abstract->ra_no,
            'level' => $a->level,
            'due_at' => optional($a->due_at)->toDateTimeString(),
            'vendor' => $a->abstract->workOrder?->vendor?->name,
            'project' => $a->abstract->workOrder?->project?->name,
            'subproject' => $a->abstract->workOrder?->subproject?->name,
            'net_payable' => (float) $a->abstract->net_payable,
        ])->all();
    }

    public static function recentBills(): array
    {
        return AbstractBill::with(['workOrder.vendor', 'workOrder.project', 'workOrder.subproject'])
            ->latest()->limit(8)->get()->map(fn ($b) => [
                'id' => $b->id,
                'abstract_number' => $b->abstract_number,
                'ra_no' => $b->ra_no,
                'status' => $b->status,
                'net_payable' => (float) $b->net_payable,
                'bill_date' => optional($b->bill_date)->format('d M Y'),
                'vendor' => $b->workOrder?->vendor?->name,
                'project' => $b->workOrder?->project?->name,
                'subproject' => $b->workOrder?->subproject?->name,
            ])->all();
    }

    public static function statusBreakdown(): array
    {
        return AbstractBill::selectRaw('status, count(*) as c, sum(net_payable) as v')
            ->groupBy('status')->get()->toArray();
    }

    /* ---------------- vendor dashboard ---------------- */

    public static function vendorStats(array $stats, ?User $user = null): array
    {
        if (! $user) {
            return $stats;
        }
        $woIds = WorkOrder::where('vendor_id', $user->vendor_id)->pluck('id');
        $bills = AbstractBill::whereIn('work_order_id', $woIds)->get();

        return array_merge($stats, [
            'work_orders' => $woIds->count(),
            'work_order_value' => (float) WorkOrder::whereIn('id', $woIds)->where('status', 'validated')->sum('total_amount'),
            'bills_total' => $bills->count(),
            'bills_in_approval' => $bills->where('status', 'in_approval')->count(),
            'bills_approved' => $bills->where('status', 'approved')->count(),
            'bills_rejected' => $bills->where('status', 'rejected')->count(),
            'net_payable' => (float) $bills->where('status', 'approved')->sum('net_payable'),
        ]);
    }

    public static function vendorRecentBills(User $user): array
    {
        $woIds = WorkOrder::where('vendor_id', $user->vendor_id)->pluck('id');

        return AbstractBill::whereIn('work_order_id', $woIds)
            ->with(['workOrder.project', 'workOrder.subproject'])->latest()->take(8)->get()
            ->map(fn ($b) => [
                'id' => $b->id,
                'abstract_number' => $b->abstract_number,
                'ra_no' => $b->ra_no,
                'status' => $b->status,
                'net_payable' => (float) $b->net_payable,
                'bill_date' => optional($b->bill_date)->format('d M Y'),
                'project' => $b->workOrder?->project?->name,
                'subproject' => $b->workOrder?->subproject?->name,
            ])->all();
    }

    /** Work-order count per vendor id — used by the core vendor list. */
    public static function workOrderCountsByVendor(?array $vendorIds = null): array
    {
        $query = WorkOrder::selectRaw('vendor_id, count(*) as c')->groupBy('vendor_id');
        if ($vendorIds !== null) {
            $query->whereIn('vendor_id', $vendorIds);
        }

        return $query->pluck('c', 'vendor_id')->all();
    }

    private static function pendingQuery(User $user)
    {
        return AbstractApproval::where('approver_id', $user->id)
            ->where('status', 'pending')
            ->whereHas('abstract', fn ($q) => $q->where('status', 'in_approval'))
            ->with(['abstract.workOrder.vendor', 'abstract.workOrder.project', 'abstract.workOrder.subproject'])
            ->orderBy('due_at');
    }
}
