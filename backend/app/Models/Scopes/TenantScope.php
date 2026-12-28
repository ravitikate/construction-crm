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
        // When explicitly inspecting a SaaS company, Super Admin may pass
        // X-Tenant-Id header (never honored for non-Super-Admin users).
        $tenantId = $user->tenant_id ?? 1;
        if (method_exists($user, 'isSuperAdmin') && $user->isSuperAdmin()) {
            $override = request()?->header('X-Tenant-Id');
            if ($override && ctype_digit((string) $override) && (int) $override > 0) {
                $tenantId = (int) $override;
            }
        }
        $builder->where($model->getTable().'.tenant_id', $tenantId);
    }
}
