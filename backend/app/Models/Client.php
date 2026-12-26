<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;

class Client extends Model
{
    use BelongsToTenant;

    protected $fillable = ['tenant_id', 'name', 'location_id', 'email', 'phone', 'gstin', 'address'];

    public function billingCompanies(): HasMany
    {
        return $this->hasMany(BillingCompany::class);
    }

    public function projects(): HasMany
    {
        return $this->hasMany(Project::class);
    }

    public function loginUser(): HasOne
    {
        return $this->hasOne(User::class)->where('user_type', 'client');
    }
}
