<?php

namespace App\Models\Concerns;

use App\Models\Scopes\TenantScope;

trait BelongsToTenant
{
    protected static function bootBelongsToTenant(): void
    {
        static::addGlobalScope(new TenantScope());

        static::creating(function ($model) {
            if (! $model->tenant_id && auth()->check()) {
                $user = auth()->user();
                $model->tenant_id = $user->tenant_id ?? 1;
            }
        });
    }

    /**
     * Allow platform Super Admin to open a specific tenant record by ID
     * (e.g. clicking "Open →" inside SaaS Control → Company 360°),
     * while list queries remain strictly scoped to Super Admin's own workspace
     * and non-Super-Admin users remain strictly isolated to their own tenant.
     */
    public function resolveRouteBinding($value, $field = null)
    {
        $user = auth()->user();
        if ($user && method_exists($user, 'isSuperAdmin') && $user->isSuperAdmin()) {
            return $this->newQueryWithoutScope(TenantScope::class)
                ->where($field ?? $this->getRouteKeyName(), $value)
                ->first();
        }

        return parent::resolveRouteBinding($value, $field);
    }
}
