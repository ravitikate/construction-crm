<?php

namespace App\Modules\Settings\Models;

use Illuminate\Database\Eloquent\Model;

class SettingValue extends Model
{
    protected $fillable = ['group', 'key', 'value'];

    protected $casts = ['value' => 'array'];
}
