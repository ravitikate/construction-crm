<?php

namespace App\Modules\Billing\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use App\Models\BillingCompany;
use App\Models\Project;
use App\Models\Subproject;
use App\Models\User;
use App\Models\Vendor;

class WorkOrder extends Model
{
    protected $fillable = [
        'order_number', 'project_id', 'subproject_id', 'billing_company_id', 'vendor_id',
        'category', 'category_type', 'reference_number', 'order_date', 'expected_date',
        'min_billing_limit', 'billing_cycle', 'payment_duration', 'retention_percent',
        'total_amount', 'status', 'created_by', 'closed_at', 'closed_by',
    ];

    protected $casts = [
        'order_date' => 'date',
        'expected_date' => 'date',
        'total_amount' => 'decimal:2',
        'closed_at' => 'datetime',
    ];

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function subproject(): BelongsTo
    {
        return $this->belongsTo(Subproject::class);
    }

    public function billingCompany(): BelongsTo
    {
        return $this->belongsTo(BillingCompany::class);
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(WorkOrderItem::class);
    }

    public function abstracts(): HasMany
    {
        return $this->hasMany(AbstractBill::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function closedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'closed_by');
    }

    public function nextRaNumber(): int
    {
        return ((int) $this->abstracts()->max('ra_no')) + 1;
    }
}
