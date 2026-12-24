<?php

namespace App\Modules\Billing\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use App\Models\Project;
use App\Models\Subproject;

class ApprovalFlow extends Model
{
    protected $fillable = ['project_id', 'subproject_id', 'approval_required'];

    protected $casts = ['approval_required' => 'boolean'];

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function subproject(): BelongsTo
    {
        return $this->belongsTo(Subproject::class);
    }

    public function levels(): HasMany
    {
        return $this->hasMany(ApprovalLevel::class)->orderBy('level');
    }
}
