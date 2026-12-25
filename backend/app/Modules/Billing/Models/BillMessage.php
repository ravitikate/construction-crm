<?php

namespace App\Modules\Billing\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use App\Models\User;

class BillMessage extends Model
{
    protected $fillable = ['abstract_bill_id', 'sender_id', 'body', 'kind', 'scope'];

    public function abstract(): BelongsTo
    {
        return $this->belongsTo(AbstractBill::class, 'abstract_bill_id');
    }

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sender_id');
    }
}
