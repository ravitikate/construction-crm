<?php

namespace App\Modules\Billing\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class DebitNote extends Model
{
    protected $fillable = [
        'abstract_bill_id', 'reason', 'steel', 'cement', 'electricity', 'other',
        'hold_bill_amount', 'advance_recovery', 'safety_debit', 'quality_debit',
        'housekeeping', 'poor_performance', 'stage_description', 'bill_description',
        'total', 'created_by',
    ];

    public function abstract(): BelongsTo
    {
        return $this->belongsTo(AbstractBill::class, 'abstract_bill_id');
    }

    public function lines(): HasMany
    {
        return $this->hasMany(DebitNoteLine::class);
    }
}
