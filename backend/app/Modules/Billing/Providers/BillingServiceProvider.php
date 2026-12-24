<?php

namespace App\Modules\Billing\Providers;

use App\Models\Project;
use App\Models\Subproject;
use App\Models\Vendor;
use App\Modules\Billing\Models\AbstractApproval;
use App\Modules\Billing\Models\AbstractBill;
use App\Modules\Billing\Models\ApprovalFlow;
use App\Modules\Billing\Models\ApprovalLevel;
use App\Modules\Billing\Models\BillMessage;
use App\Modules\Billing\Models\Budget;
use App\Modules\Billing\Models\WorkOrder;
use App\Modules\Billing\Support\DashboardData;
use App\Support\ModuleHooks;
use Illuminate\Support\ServiceProvider;

/**
 * Billing module — self-contained: its models, controllers, services,
 * routes/api.php, database migrations and seeders all live inside
 * app/Modules/Billing. Loaded only when config('modules.billing.enabled') is
 * true, so removing the folder + the config line removes the module completely.
 */
class BillingServiceProvider extends ServiceProvider
{
    private function enabled(): bool
    {
        return \App\Support\ModuleRegistry::enabled('billing');
    }

    public function register(): void
    {
        if (! $this->enabled()) {
            return;
        }
        $this->loadMigrationsFrom(__DIR__.'/../Database/Migrations');
    }

    public function boot(): void
    {
        if (! $this->enabled()) {
            return;
        }

        if (is_file(__DIR__.'/../routes/api.php')) {
            $this->loadRoutesFrom(__DIR__.'/../routes/api.php');
        }

        // Reverse relations the module adds onto core models — core itself stays free of billing code.
        Project::resolveRelationUsing('approvalFlows', fn (Project $p) => $p->hasMany(ApprovalFlow::class));
        Project::resolveRelationUsing('budgets', fn (Project $p) => $p->hasMany(Budget::class));
        Project::resolveRelationUsing('workOrders', fn (Project $p) => $p->hasMany(WorkOrder::class));
        Subproject::resolveRelationUsing('budgets', fn (Subproject $s) => $s->hasMany(Budget::class));
        Subproject::resolveRelationUsing('workOrders', fn (Subproject $s) => $s->hasMany(WorkOrder::class));
        Vendor::resolveRelationUsing('workOrders', fn (Vendor $v) => $v->hasMany(WorkOrder::class));

        // Plug billing figures into the core dashboard through hooks (no core imports needed).
        ModuleHooks::register('dashboard.stats', fn ($p) => [
            'stats' => DashboardData::stats($p['stats'], $p['user']), 'user' => $p['user'],
        ]);
        ModuleHooks::register('dashboard.pending_approvals', fn ($user) => DashboardData::pendingApprovals($user));
        ModuleHooks::register('dashboard.recent_bills', fn ($user) => DashboardData::recentBills());
        ModuleHooks::register('dashboard.status_breakdown', fn ($user) => DashboardData::statusBreakdown());

        ModuleHooks::register('dashboard.vendor_stats', fn ($p) => [
            'stats' => DashboardData::vendorStats($p['stats'], $p['user']), 'user' => $p['user'],
        ]);
        ModuleHooks::register('dashboard.vendor_recent_bills', fn ($user) => DashboardData::vendorRecentBills($user));

        ModuleHooks::register('vendors.work_order_counts', fn ($vendorIds) => DashboardData::workOrderCountsByVendor($vendorIds));

        ModuleHooks::register('projects.show', function ($project) {
            $project->load('approvalFlows.levels.user:id,name');
            return $project;
        });

        // ── Project / tower details page (round 3): budget heads, WOs, bills, charts ──
        ModuleHooks::register('projects.details', fn ($p) => \App\Modules\Billing\Support\ProjectDetailsData::build($p, $p['project'], null));
        ModuleHooks::register('subprojects.details', fn ($p) => \App\Modules\Billing\Support\ProjectDetailsData::build($p, null, $p['subproject']));
        ModuleHooks::register('projects.usage', fn ($p) => \App\Modules\Billing\Support\ProjectDetailsData::projectUsage($p));
        ModuleHooks::register('subprojects.usage', fn ($p) => \App\Modules\Billing\Support\ProjectDetailsData::subprojectUsage($p));

        // Budget-WBS pool for the PO module's WBS validation (PO reads through this hook)
        ModuleHooks::register('billing.budget_wbs_codes', function ($p) {
            $codes = \App\Modules\Billing\Models\BudgetItem::query()
                ->whereHas('budget', fn ($q) => $q->where('project_id', $p['project_id'])->where('subproject_id', $p['subproject_id'])->where('status', 'validated'))
                ->whereNotNull('wbs_code')->pluck('wbs_code')->all();
            return ['project_id' => $p['project_id'], 'subproject_id' => $p['subproject_id'], 'codes' => $codes];
        });

        // Lines that carry a WBS code, for Settings → Heads & WBS
        ModuleHooks::register('settings.wbs_usage', function ($p) {
            $inTower = fn ($q) => $q->where('project_id', $p['project_id'])->where('subproject_id', $p['subproject_id']);
            $p['usage']['Budget'] = \App\Modules\Billing\Models\BudgetItem::whereHas('budget', $inTower)
                ->whereNotNull('wbs_code')->get(['wbs_code', 'budget_head'])->toArray();
            $p['usage']['Work order'] = \App\Modules\Billing\Models\WorkOrderItem::whereHas('workOrder', $inTower)
                ->whereNotNull('wbs_code')->get(['wbs_code', 'description'])->toArray();
            return $p;
        });

        // ── Delete guards for core entities that billing history references ──
        ModuleHooks::register('users.usage', function ($p) {
            $user = $p['user'];
            $usage = $p['usage'];
            $usage['bills submitted'] = AbstractBill::where('submitted_by', $user->id)->count();
            $usage['approvals on bills'] = AbstractApproval::where('approver_id', $user->id)->count();
            $usage['approval flow levels'] = ApprovalLevel::where('user_id', $user->id)->count();
            $usage['bill messages'] = BillMessage::where('sender_id', $user->id)->count();
            return ['user' => $user, 'usage' => $usage];
        });
        ModuleHooks::register('vendors.usage', function ($p) {
            $vendor = $p['vendor'];
            $usage = $p['usage'];
            $usage['work orders'] = WorkOrder::where('vendor_id', $vendor->id)->count();
            $usage = ModuleHooks::run('purchase_orders.vendor_usage', ['vendor' => $vendor, 'usage' => $usage])['usage'] ?? $usage;
            return ['vendor' => $vendor, 'usage' => $usage];
        });
    }
}
