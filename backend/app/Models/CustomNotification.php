<?php

namespace App\Models;

use App\Models\Concerns\BelongsToTenant;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class CustomNotification extends Model
{
    use BelongsToTenant;

    protected $fillable = [
        'tenant_id',
        'title',
        'body',
        'priority',
        'send_to_admin',
        'role_ids',
        'department_ids',
        'designation_ids',
        'recipients_count',
        'sent_by',
    ];

    protected $casts = [
        'send_to_admin' => 'boolean',
        'role_ids' => 'array',
        'department_ids' => 'array',
        'designation_ids' => 'array',
        'recipients_count' => 'integer',
    ];

    public function sender(): BelongsTo
    {
        return $this->belongsTo(User::class, 'sent_by');
    }
}
