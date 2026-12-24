<?php

namespace App\Modules\Billing\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BillHold extends Model
{
    protected $fillable = ['abstract_bill_id', 'amount', 'reason', 'released_at', 'created_by', 'released_by'];

    protected $casts = ['released_at' => 'datetime'];

    public function abstract(): BelongsTo
    {
        return $this->belongsTo(AbstractBill::class, 'abstract_bill_id');
    }
}
