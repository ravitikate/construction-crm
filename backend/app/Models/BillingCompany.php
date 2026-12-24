<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BillingCompany extends Model
{
    protected $fillable = ['client_id', 'name', 'email', 'phone', 'gstin', 'address'];

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }
}
