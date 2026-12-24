<?php

namespace App\Modules\Settings\Models;

use App\Models\Subproject;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One WBS code of a tower. Where it sits is read from the code (PL0001-Bldg-1.1
 * is a child of PL0001-Bldg-1), so there is no parent id to keep in step.
 * A top-level code has a budget head; the codes below it have a description.
 */
class WbsCode extends Model
{
    protected $fillable = ['subproject_id', 'code', 'budget_head_id', 'description', 'tds_percent'];

    protected $casts = ['tds_percent' => 'float'];

    public function subproject(): BelongsTo
    {
        return $this->belongsTo(Subproject::class);
    }

    public function budgetHead(): BelongsTo
    {
        return $this->belongsTo(MasterOption::class);
    }
}
