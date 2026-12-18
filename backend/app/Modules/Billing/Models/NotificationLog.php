<?php

namespace App\Modules\Billing\Models;

use Illuminate\Database\Eloquent\Model;

class NotificationLog extends Model
{
    protected $fillable = ['user_id', 'channel', 'to_address', 'subject', 'body', 'status'];
}
