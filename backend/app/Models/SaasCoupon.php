<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SaasCoupon extends Model
{
    protected $fillable = [
        'code', 'discount_type', 'discount_value', 'max_uses',
        'used_count', 'expires_at', 'is_active',
    ];

    protected $casts = [
        'discount_value' => 'float',
        'max_uses' => 'integer',
        'used_count' => 'integer',
        'expires_at' => 'date',
        'is_active' => 'boolean',
    ];
}
