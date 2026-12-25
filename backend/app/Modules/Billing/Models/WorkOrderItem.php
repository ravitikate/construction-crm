<?php

namespace App\Modules\Billing\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class WorkOrderItem extends Model
{
    protected $fillable = ['work_order_id', 'sr_no', 'wbs_code', 'wbs_code_id', 'description', 'unit', 'quantity', 'rate', 'amount', 'retention_percent', 'gst_percent', 'tds_percent', 'executed_qty'];

    protected $casts = ['quantity' => 'decimal:3', 'executed_qty' => 'decimal:3', 'tds_percent' => 'float'];

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }

    public function billItems(): HasMany
    {
        return $this->hasMany(AbstractBillItem::class);
    }

    /** Quantity certified across all approved abstracts. */
    public function approvedQty(): float
    {
        return (float) $this->billItems()
            ->whereHas('abstract', fn ($q) => $q->where('status', 'approved'))
            ->sum('qty');
    }

    public function approvedAmount(): float
    {
        return (float) $this->billItems()
            ->whereHas('abstract', fn ($q) => $q->where('status', 'approved'))
            ->sum('amount');
    }

    /** Quantity in abstracts currently pending approval. */
    public function pendingQty(): float
    {
        return (float) $this->billItems()
            ->whereHas('abstract', fn ($q) => $q->whereIn('status', ['in_approval', 'draft']))
            ->sum('qty');
    }

    public function remainingQty(): float
    {
        return max(0, (float) $this->quantity - $this->approvedQty());
    }

    public function wbsCode()
    {
        return $this->belongsTo(\App\Modules\Settings\Models\WbsCode::class, 'wbs_code_id');
    }
}
