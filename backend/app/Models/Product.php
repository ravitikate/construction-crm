<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;

class Product extends Model
{
    use BelongsToTenant;

    protected $fillable = ['tenant_id', 'name', 'code', 'category', 'unit', 'default_rate', 'hsn_code', 'is_active'];

    protected $casts = ['default_rate' => 'float', 'is_active' => 'boolean'];
}
