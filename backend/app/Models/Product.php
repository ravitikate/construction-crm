<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Product extends Model
{
    protected $fillable = ['name', 'code', 'category', 'unit', 'default_rate', 'hsn_code', 'is_active'];

    protected $casts = ['default_rate' => 'float', 'is_active' => 'boolean'];
}
