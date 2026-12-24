<?php

namespace App\Modules\Billing\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class AbstractBillItem extends Model
{
    protected $fillable = ['abstract_bill_id', 'work_order_item_id', 'prev_qty', 'qty', 'rate', 'amount', 'gst_percent', 'gst_amount', 'retention_percent', 'retention_amount', 'total'];

    public function abstract(): BelongsTo
    {
        return $this->belongsTo(AbstractBill::class, 'abstract_bill_id');
    }

    public function workOrderItem(): BelongsTo
    {
        return $this->belongsTo(WorkOrderItem::class);
    }
}
