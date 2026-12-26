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
}
