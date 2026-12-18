<?php

namespace App\Modules\Billing\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use App\Models\Project;
use App\Models\Subproject;
use App\Models\User;

class Budget extends Model
{
    protected $fillable = ['project_id', 'subproject_id', 'title', 'status', 'total_amount', 'notes', 'created_by'];

    protected $casts = ['total_amount' => 'decimal:2'];

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function subproject(): BelongsTo
    {
        return $this->belongsTo(Subproject::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(BudgetItem::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
