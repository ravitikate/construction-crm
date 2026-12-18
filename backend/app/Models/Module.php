<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Module extends Model
{
    protected $primaryKey = 'key';

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = ['key', 'label', 'description', 'enabled', 'sort_order'];

    protected $casts = ['enabled' => 'boolean', 'sort_order' => 'integer'];
}
