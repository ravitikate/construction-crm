<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CustomDashboard extends Model
{
    protected $fillable = [
        'name',
        'description',
        'is_default',
        'fy_start_month',
        'config',
        'created_by',
    ];

    protected $casts = [
        'is_default' => 'boolean',
        'fy_start_month' => 'integer',
        'config' => 'array',
    ];

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
