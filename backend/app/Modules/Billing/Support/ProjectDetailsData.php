<?php

namespace App\Modules\Billing\Support;

use App\Models\Project;
use App\Models\Subproject;
use App\Modules\Billing\Models\AbstractBill;
use App\Modules\Billing\Models\Budget;
use App\Modules\Billing\Models\BudgetItem;
use App\Modules\Billing\Models\Payment;
use App\Modules\Billing\Models\WorkOrder;
use App\Modules\Billing\Support\WorkOrderBudgetCommitments;
use App\Support\ModuleHooks;
use App\Support\WbsMatcher;

/**
 * Builds the billing side of the Project / Subproject details page:
 *  - budget heads table: Budget Amount | Committed (PO + WO) | Actual (billed)
 *  - work orders (with combined billed amount across all their bills)
 *  - purchase orders (via the `purchase_orders.details` hook — optional module)
 *  - bills, vendors, chart series, totals.
 * Registered into core by BillingServiceProvider via ModuleHooks.
 */
class ProjectDetailsData
{
    public static function build(array $payload, ?Project $project = null, ?Subproject $subproject = null): array
    {
        $projectId = $project?->id ?? $subproject?->project_id;
        $subId = $subproject?->id;
        $project ??= $subproject?->project;

        // ── Budget heads (aggregate across the tower's budgets) ──
        $budgets = Budget::with('items')
            ->where('project_id', $projectId)
            ->where('status', 'validated')
            ->when($subId, fn ($q) => $q->where('subproject_id', $subId))
            ->get();

        $woItems = WorkOrderBudgetCommitments::forScope($projectId, $subId);

        // Purchase-order items come through a hook (PO module is optional)
        $poItems = ModuleHooks::run('purchase_orders.items_for_details', ['project_id' => $projectId, 'subproject_id' => $subId], ['rows' => []])['rows'] ?? [];

        $heads = [];
        foreach ($budgets as $b) {
            foreach ($b->items as $it) {
                $key = WbsMatcher::norm($it->wbs_code) ?: ('head:'.($it->budget_head ?: $it->id));
                if (! isset($heads[$key])) {
                    $heads[$key] = [
                        'wbs_code' => $it->wbs_code,
                        'budget_head' => $it->budget_head ?: $it->wbs_code,
                        'type' => $it->type,
                        'budget_amount' => 0.0,
                        'committed_wo' => 0.0,
                        'committed_po' => 0.0,
                        'actual' => 0.0,
                    ];
                }
                $heads[$key]['budget_amount'] += (float) $it->amount;
            }
        }

        $matchHead = function (?string $wbs) use (&$heads) {
            $w = WbsMatcher::norm($wbs);
            if ($w === '') {
                return null;
            }
            foreach ($heads as $key => $h) {
                $b = WbsMatcher::norm($h['wbs_code'] ?? '');
                if ($b !== '' && ($w === $b || str_starts_with($w, $b.'.'))) {
                    return $key;
                }
            }
            return null;
        };

        foreach ($woItems as $it) {
            $key = $matchHead($it['wbs_code']);
            if ($key !== null) {
                $heads[$key]['committed_wo'] += (float) $it['amount'];
            }
        }
        foreach ($poItems as $it) {
            $key = $matchHead($it['wbs_code'] ?? null);
            if ($key !== null) {
                $heads[$key]['committed_po'] += (float) ($it['amount'] ?? 0);
            }
        }

        // Actual = certified amount (basic) only for fully approved bills (after highest-level Tax Bill approval)
        $billsQuery = AbstractBill::with(['workOrder.vendor:id,name', 'workOrder.subproject:id,name', 'items.workOrderItem:id,wbs_code'])
            ->whereHas('workOrder', fn ($q) => $q->where('project_id', $projectId)->when($subId, fn ($q2) => $q2->where('subproject_id', $subId)))
            ->where('status', '!=', 'rejected');
        $bills = $billsQuery->orderByDesc('id')->get();

        foreach ($bills as $bill) {
            if ($bill->status !== 'approved') {
                continue;
            }
            foreach ($bill->items as $bit) {
                $key = $matchHead($bit->workOrderItem?->wbs_code);
                if ($key !== null) {
                    $heads[$key]['actual'] += (float) $bit->amount;
                }
            }
        }

        // ── Work orders + combined bills per WO ──
        $workOrders = WorkOrder::with(['vendor:id,name', 'subproject:id,name', 'project:id,name,short_code'])
            ->where('project_id', $projectId)
            ->when($subId, fn ($q) => $q->where('subproject_id', $subId))
            ->orderByDesc('id')->get()
            ->map(function ($wo) {
                $agg = AbstractBill::where('work_order_id', $wo->id)
                    ->selectRaw("count(*) as bills_count, sum(case when status != 'rejected' then gross_amount else 0 end) as billed, sum(case when status = 'approved' then net_payable else 0 end) as net_approved")->first();
                $paid = (float) Payment::whereHas('abstract', fn ($b) => $b->where('work_order_id', $wo->id))->sum('amount');
                return [
                    'id' => $wo->id,
                    'order_number' => $wo->order_number,
                    'vendor' => $wo->vendor?->name,
                    'subproject' => $wo->subproject?->name,
                    'order_date' => optional($wo->order_date)->format('Y-m-d'),
                    'status' => $wo->status,
                    'total_amount' => (float) $wo->total_amount,
                    'bills_count' => (int) ($agg->bills_count ?? 0),
                    'billed_amount' => (float) ($agg->billed ?? 0),
                    'net_approved' => (float) ($agg->net_approved ?? 0),
                    'paid_amount' => $paid,
                ];
            })->values()->all();

        // ── Purchase orders via hook ──
        $purchaseOrders = ModuleHooks::run('purchase_orders.details', ['project_id' => $projectId, 'subproject_id' => $subId], ['rows' => []])['rows'] ?? [];

        // ── Bills list ──
        $billRows = $bills->map(fn ($b) => [
            'id' => $b->id, 'abstract_number' => $b->abstract_number, 'ra_no' => $b->ra_no,
            'bill_date' => optional($b->bill_date)->format('Y-m-d'), 'status' => $b->status,
            'gross_amount' => (float) $b->gross_amount, 'net_payable' => (float) $b->net_payable,
            'vendor' => $b->workOrder?->vendor?->name,
            'work_order' => $b->workOrder ? ['id' => $b->workOrder->id, 'order_number' => $b->workOrder->order_number] : null,
        ])->values()->all();

        // ── Vendors involved ──
        $vendorMap = [];
        foreach ($workOrders as $wo) {
            if ($wo['vendor'] && ! isset($vendorMap[$wo['vendor']])) {
                $vendorMap[$wo['vendor']] = ['name' => $wo['vendor'], 'work_orders' => 0, 'wo_value' => 0.0, 'billed' => 0.0, 'bills' => 0];
            }
            if ($wo['vendor']) {
                $vendorMap[$wo['vendor']]['work_orders']++;
                $vendorMap[$wo['vendor']]['wo_value'] += $wo['total_amount'];
                $vendorMap[$wo['vendor']]['billed'] += $wo['billed_amount'];
                $vendorMap[$wo['vendor']]['bills'] += $wo['bills_count'];
            }
        }
        // Vendors from POs (via hook)
        foreach ($purchaseOrders as $po) {
            $vn = $po['vendor'] ?? null;
            if ($vn && ! isset($vendorMap[$vn])) {
                $vendorMap[$vn] = ['name' => $vn, 'work_orders' => 0, 'wo_value' => 0.0, 'billed' => 0.0, 'bills' => 0];
            }
        }

        if (! $subId) {
            // Project-level overview combines towers by budget head name without WBS codes.
            $combined = [];
            foreach ($heads as $h) {
                $label = trim((string) ($h['budget_head'] ?: $h['wbs_code']));
                $key = mb_strtolower($label);
                if (! isset($combined[$key])) {
                    $combined[$key] = [
                        'wbs_code' => null,
                        'budget_head' => $label,
                        'type' => $h['type'] ?? null,
                        'budget_amount' => 0.0,
                        'committed_wo' => 0.0,
                        'committed_po' => 0.0,
                        'actual' => 0.0,
                    ];
                }
                $combined[$key]['budget_amount'] += (float) $h['budget_amount'];
                $combined[$key]['committed_wo'] += (float) $h['committed_wo'];
                $combined[$key]['committed_po'] += (float) $h['committed_po'];
                $combined[$key]['actual'] += (float) $h['actual'];
            }
            $headRows = array_values($combined);
            usort($headRows, fn ($a, $b) => strcasecmp((string) $a['budget_head'], (string) $b['budget_head']));
        } else {
            $headRows = array_values($heads);
            usort($headRows, fn ($a, $b) => strcmp((string) $a['wbs_code'], (string) $b['wbs_code']));
        }

        $totals = [
            'budget' => round(array_sum(array_column($headRows, 'budget_amount')), 2),
            'committed_wo' => round(array_sum(array_column($headRows, 'committed_wo')), 2),
            'committed_po' => round(array_sum(array_column($headRows, 'committed_po')), 2),
            'actual_billed' => round(array_sum(array_column($headRows, 'actual')), 2),
            'net_payable' => round(array_sum(array_column($billRows, 'net_payable')), 2),
            'paid' => round((float) Payment::whereHas('abstract', fn ($b) => $b->whereHas('workOrder', fn ($w) => $w->where('project_id', $projectId)->when($subId, fn ($q2) => $q2->where('subproject_id', $subId))))->sum('amount'), 2),
        ];

        // ── Chart series ──
        $byStatus = collect($billRows)->groupBy('status')->map(fn ($g, $k) => ['status' => $k, 'count' => count($g), 'value' => round(array_sum(array_column($g->all(), 'net_payable')), 2)])->values()->all();

        $topHeads = collect($headRows)->sortByDesc(fn ($h) => $h['budget_amount'])->take(8)->map(fn ($h) => [
            'label' => mb_strimwidth($h['budget_head'] ?: $h['wbs_code'], 0, 26, '…'),
            'budget' => round($h['budget_amount'], 2),
            'committed' => round($h['committed_wo'] + $h['committed_po'], 2),
            'actual' => round($h['actual'], 2),
        ])->values()->all();

        $payload['budget_heads'] = $headRows;
        $payload['work_orders'] = $workOrders;
        $payload['purchase_orders'] = $purchaseOrders;
        $payload['bills'] = $billRows;
        $payload['vendors'] = array_values($vendorMap);
        $payload['charts'] = ['bill_status' => $byStatus, 'top_heads' => $topHeads];
        $payload['totals'] = $totals;

        return $payload;
    }

    /** Usage counts for the project delete guard (billing side). */
    public static function projectUsage(array $payload): array
    {
        $project = $payload['project'];
        $usage = $payload['usage'];
        $usage['budgets'] = Budget::where('project_id', $project->id)->count();
        $usage['work_orders'] = WorkOrder::where('project_id', $project->id)->count();
        $usage = ModuleHooks::run('purchase_orders.project_usage', ['project' => $project, 'usage' => $usage])['usage'] ?? $usage;
        return ['project' => $project, 'usage' => $usage];
    }

    /** Usage counts for the tower delete guard (billing side). */
    public static function subprojectUsage(array $payload): array
    {
        $sub = $payload['subproject'];
        $usage = $payload['usage'];
        $usage['budgets'] = Budget::where('subproject_id', $sub->id)->count();
        $usage['work_orders'] = WorkOrder::where('subproject_id', $sub->id)->count();
        $usage = ModuleHooks::run('purchase_orders.subproject_usage', ['subproject' => $sub, 'usage' => $usage])['usage'] ?? $usage;
        return ['subproject' => $sub, 'usage' => $usage];
    }
}
