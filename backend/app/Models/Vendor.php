<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Vendor extends Model
{
    use BelongsToTenant;

    protected $fillable = ['tenant_id', 'name', 'contact_person', 'email', 'phone', 'gstin', 'pan', 'address', 'category'];

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }
}
