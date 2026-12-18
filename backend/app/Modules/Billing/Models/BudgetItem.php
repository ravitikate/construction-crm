<?php

namespace App\Modules\Billing\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BudgetItem extends Model
{
    protected $fillable = ['budget_id', 'sr_no', 'budget_head', 'wbs_code', 'description', 'unit', 'quantity', 'rate', 'amount', 'type'];

    public function budget(): BelongsTo
    {
        return $this->belongsTo(Budget::class);
    }
}
