<?php

namespace App\Modules\Billing\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use App\Models\User;

class BillEvent extends Model
{
    protected $fillable = ['abstract_bill_id', 'action', 'description', 'actor_id'];

    public function abstract(): BelongsTo
    {
        return $this->belongsTo(AbstractBill::class, 'abstract_bill_id');
    }

    public function actor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'actor_id');
    }
}
