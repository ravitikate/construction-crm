<?php

namespace App\Models\Scopes;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Scope;

class TenantScope implements Scope
{
    public function apply(Builder $builder, Model $model): void
    {
        if (app()->runningInConsole() && ! app()->runningUnitTests()) {
            return;
        }

        $user = auth()->user();
        if (! $user) {
            return;
        }

        // Super Admin works inside their own workspace (tenant #1) on regular pages.
        // To inspect any other company's data, use SaaS Control (/saas/companies/{id}),
        // which explicitly queries with withoutGlobalScopes().
        $tenantId = $user->tenant_id ?? 1;
        $builder->where($model->getTable().'.tenant_id', $tenantId);
    }
}
