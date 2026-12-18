<?php

namespace App\Modules\Billing\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Payment extends Model
{
    protected $fillable = ['abstract_bill_id', 'reference_number', 'payment_date', 'amount', 'payment_type', 'mode', 'gateway', 'gateway_reference', 'gateway_status', 'utr', 'remarks', 'recorded_by'];

    protected $casts = ['payment_date' => 'date'];

    public function abstract(): BelongsTo
    {
        return $this->belongsTo(AbstractBill::class, 'abstract_bill_id');
    }
}
