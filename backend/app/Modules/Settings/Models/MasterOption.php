<?php

namespace App\Modules\Settings\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class MasterOption extends Model
{
    use BelongsToTenant;
    /**
     * Dropdown masters used across the app:
     *  - location / unit / gst_rate / retention_rate  (original)
     *  - billing_cycle / payment_cycle                (work order / PO terms)
     *  - category / category_type                     (contractor|consultant, material|labour|material_labour)
     *  - debit_head                                   (debit note heads)
     *  - bill_status                                  (Approved / Unapproved / Partially Paid / Paid)
     *  - budget_head                                  (Earth Work, Reinforcement Steel … — see WbsCode)
     */
    public const TYPES = [
        'location', 'unit', 'gst_rate', 'retention_rate', 'tds_rate',
        'billing_cycle', 'payment_cycle', 'category', 'category_type',
        'debit_head', 'bill_status', 'budget_head',
        'building_type', 'construction_type', 'timezone',
    ];

    public const PERCENT_TYPES = ['gst_rate', 'retention_rate', 'tds_rate'];

    protected $fillable = ['tenant_id', 'type', 'label', 'value', 'meta', 'is_active', 'sort_order'];

    protected $casts = ['is_active' => 'boolean', 'value' => 'float'];
}
