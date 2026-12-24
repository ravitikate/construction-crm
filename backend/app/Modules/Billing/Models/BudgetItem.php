<?php

namespace App\Modules\Billing\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BudgetItem extends Model
{
    protected $fillable = ['budget_id', 'sr_no', 'budget_head', 'budget_head_id', 'wbs_code', 'wbs_code_id', 'description', 'unit', 'quantity', 'rate', 'tds_percent', 'amount', 'type'];

    protected $casts = ['tds_percent' => 'float'];

    public function budget(): BelongsTo
    {
        return $this->belongsTo(Budget::class);
    }

    public function budgetHead()
    {
        return $this->belongsTo(\App\Modules\Settings\Models\MasterOption::class, 'budget_head_id');
    }

    public function wbsCode()
    {
        return $this->belongsTo(\App\Modules\Settings\Models\WbsCode::class, 'wbs_code_id');
    }
}
