<?php

namespace App\Modules\Billing\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use App\Models\User;

class AbstractApproval extends Model
{
    protected $fillable = ['abstract_bill_id', 'level', 'approver_id', 'status', 'remarks', 'due_at', 'acted_at'];

    protected $casts = ['due_at' => 'datetime', 'acted_at' => 'datetime'];

    public function abstract(): BelongsTo
    {
        return $this->belongsTo(AbstractBill::class, 'abstract_bill_id');
    }

    public function approver(): BelongsTo
    {
        return $this->belongsTo(User::class, 'approver_id');
    }
}
