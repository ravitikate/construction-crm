<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SaasTenant extends Model
{
    protected $fillable = [
        'company_name', 'slug', 'owner_name', 'owner_email', 'phone',
        'custom_domain', 'plan_id', 'billing_cycle', 'status',
        'trial_ends_at', 'renewal_date', 'modules_override', 'notes',
    ];

    protected $casts = [
        'trial_ends_at' => 'date',
        'renewal_date' => 'date',
        'modules_override' => 'array',
    ];

    public function plan(): BelongsTo
    {
        return $this->belongsTo(SaasPlan::class, 'plan_id');
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(SaasInvoice::class, 'tenant_id');
    }
}
