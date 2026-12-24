<?php

namespace App\Modules\Purchase\Providers;

use App\Models\Project;
use App\Models\Subproject;
use App\Models\Vendor;
use App\Modules\Purchase\Models\PurchaseOrder;
use App\Modules\Purchase\Models\PurchaseOrderItem;
use App\Modules\Purchase\Support\PurchaseOrderBudgetCommitments;
use App\Support\ModuleHooks;
use Illuminate\Support\ServiceProvider;

/**
 * Purchase module — self-contained: purchase orders with their own models,
 * controllers, routes/api.php, migrations and provider. Loaded only when
 * config('modules.purchase.enabled') is true.
 */
class PurchaseServiceProvider extends ServiceProvider
{
    private function enabled(): bool
    {
        return \App\Support\ModuleRegistry::enabled('purchase');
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

        // Reverse relations onto core models
        Project::resolveRelationUsing('purchaseOrders', fn (Project $p) => $p->hasMany(PurchaseOrder::class));
        Subproject::resolveRelationUsing('purchaseOrders', fn (Subproject $s) => $s->hasMany(PurchaseOrder::class));
        Vendor::resolveRelationUsing('purchaseOrders', fn (Vendor $v) => $v->hasMany(PurchaseOrder::class));

        // ── Hooks consumed by core / billing (no direct cross-module imports there) ──
        ModuleHooks::register('purchase_orders.details', fn ($p) => \App\Modules\Purchase\Support\PurchaseDetails::detailsRows($p));
        ModuleHooks::register('purchase_orders.items_for_details', fn ($p) => \App\Modules\Purchase\Support\PurchaseDetails::itemsForDetails($p));
        ModuleHooks::register('purchase_orders.validated_items_for_budget', fn ($p) => [
            'rows' => PurchaseOrderBudgetCommitments::forScope($p['project_id'], $p['subproject_id']),
        ]);
        ModuleHooks::register('projects.usage', fn ($p) => [
            'project' => $p['project'],
            'usage' => $p['usage'] + ['purchase_orders' => PurchaseOrder::where('project_id', $p['project']->id)->count()],
        ]);
        ModuleHooks::register('subprojects.usage', fn ($p) => [
            'subproject' => $p['subproject'],
            'usage' => $p['usage'] + ['purchase_orders' => PurchaseOrder::where('subproject_id', $p['subproject']->id)->count()],
        ]);
        ModuleHooks::register('vendors.usage', fn ($p) => [
            'vendor' => $p['vendor'],
            'usage' => $p['usage'] + ['purchase orders' => PurchaseOrder::where('vendor_id', $p['vendor']->id)->count()],
        ]);

        // Budget-WBS helpers for billing's edit guards and the PO WBS dropdown
        ModuleHooks::register('billing.used_wbs', function ($p) {
            $codes = PurchaseOrderItem::query()
                ->whereHas('purchaseOrder', fn ($q) => $q->where('project_id', $p['project_id'])->where('subproject_id', $p['subproject_id']))
                ->whereNotNull('wbs_code')->pluck('wbs_code')->all();
            return ['project_id' => $p['project_id'], 'subproject_id' => $p['subproject_id'], 'codes' => array_merge($p['codes'] ?? [], $codes)];
        });

        // Lines that carry a WBS code, for Settings → Heads & WBS
        ModuleHooks::register('settings.wbs_usage', function ($p) {
            $p['usage']['Purchase order'] = PurchaseOrderItem::query()
                ->whereHas('purchaseOrder', fn ($q) => $q->where('project_id', $p['project_id'])->where('subproject_id', $p['subproject_id']))
                ->whereNotNull('wbs_code')->get(['wbs_code', 'description'])->toArray();
            return $p;
        });
    }
}
