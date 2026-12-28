<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use App\Models\User;

class Role extends Model
{
    protected $fillable = ['tenant_id', 'name', 'slug', 'description', 'is_protected'];

    protected $casts = ['is_protected' => 'boolean'];

    public function permissions(): BelongsToMany
    {
        return $this->belongsToMany(Permission::class);
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public function scopeForTenant($query, int $tenantId)
    {
        return $query->where('tenant_id', $tenantId);
    }

    /**
     * Clone starter roles + permissions (excluding SaaS platform permissions)
     * for a newly created company workspace so each company manages its own RBAC.
     */
    public static function seedForTenant(int $tenantId): ?self
    {
        $templates = static::with('permissions')
            ->where('tenant_id', 1)
            ->whereNotIn('slug', ['super-admin', 'seo'])
            ->get();

        $companyAdminRole = null;
        foreach ($templates as $tpl) {
            $role = static::firstOrCreate(
                ['tenant_id' => $tenantId, 'slug' => $tpl->slug],
                [
                    'name' => $tpl->name,
                    'description' => $tpl->description,
                    'is_protected' => $tpl->slug === 'company-admin',
                ]
            );
            if ($role->wasRecentlyCreated) {
                $permIds = $tpl->permissions
                    ->where('module', '!=', 'saas')
                    ->pluck('id')
                    ->all();
                $role->permissions()->sync($permIds);
            }
            if ($tpl->slug === 'company-admin') {
                $companyAdminRole = $role;
            }
        }

        return $companyAdminRole;
    }
}
