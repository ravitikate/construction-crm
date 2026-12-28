<?php

namespace App\Modules\Bidding\Models;

use App\Models\Project;
use App\Models\Vendor;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Bid extends Model
{
    protected $fillable = ['project_id', 'subproject_id', 'vendor_id', 'title', 'reference_number',
        'due_date', 'quoted_amount', 'status', 'notes', 'created_by'];

    protected $casts = ['due_date' => 'date', 'quoted_amount' => 'decimal:2'];

    public function project(): BelongsTo
    {
        return $this->belongsTo(Project::class);
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class);
    }
}
