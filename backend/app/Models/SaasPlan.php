<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SaasPlan extends Model
{
    protected $fillable = [
        'name', 'slug', 'description', 'monthly_price', 'yearly_price',
        'trial_days', 'max_users', 'max_projects', 'max_storage_mb',
        'modules', 'is_addon', 'is_active',
    ];

    protected $casts = [
        'monthly_price' => 'float',
        'yearly_price' => 'float',
        'trial_days' => 'integer',
        'max_users' => 'integer',
        'max_projects' => 'integer',
        'max_storage_mb' => 'integer',
        'modules' => 'array',
        'is_addon' => 'boolean',
        'is_active' => 'boolean',
    ];

    public function tenants(): HasMany
    {
        return $this->hasMany(SaasTenant::class, 'plan_id');
    }
}
