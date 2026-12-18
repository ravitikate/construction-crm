<?php

namespace App\Modules\Billing\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Invoice extends Model
{
    protected $fillable = ['abstract_bill_id', 'invoice_number', 'invoice_date', 'taxable_amount', 'gst_amount', 'total_amount', 'file_path', 'status', 'remarks', 'submitted_by'];

    protected $casts = ['invoice_date' => 'date'];

    public function abstract(): BelongsTo
    {
        return $this->belongsTo(AbstractBill::class, 'abstract_bill_id');
    }

    public function documents(): HasMany
    {
        return $this->hasMany(BillDocument::class);
    }
}
