<?php

namespace App\Modules\Purchase\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class PurchaseOrderItem extends Model
{
    protected $fillable = ['purchase_order_id', 'sr_no', 'wbs_code', 'description', 'unit', 'quantity', 'rate', 'amount', 'retention_percent', 'gst_percent', 'used_quantity'];

    protected $casts = ['used_quantity' => 'decimal:3'];

    public function purchaseOrder(): BelongsTo
    {
        return $this->belongsTo(PurchaseOrder::class);
    }
}
