<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;

class BillingCompany extends Model
{
    use BelongsToTenant;

    protected $fillable = ['tenant_id', 'client_id', 'name', 'email', 'phone', 'gstin', 'address'];

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function loginUser(): HasOne
    {
        return $this->hasOne(User::class)->where('user_type', 'billing_company');
    }
}
