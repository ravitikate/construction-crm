<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Vendor extends Model
{
    protected $fillable = ['name', 'contact_person', 'email', 'phone', 'gstin', 'pan', 'address', 'category'];

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }
}
