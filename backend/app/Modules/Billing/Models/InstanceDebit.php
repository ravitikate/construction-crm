<?php

namespace App\Modules\Billing\Models;

use App\Models\User;
use App\Models\Vendor;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * One-time ("instance") debit created against a vendor / work order. It stays
 * pending until the NEXT bill for that work order (or vendor, when no WO is
 * set) is created — then it is auto-added to that bill's debit note and
 * marked applied. Only users the admin has flagged with can_instance_debit
 * may create these.
 */
class InstanceDebit extends Model
{
    protected $fillable = [
        'vendor_id', 'work_order_id', 'assigned_user_id', 'head', 'amount', 'reason',
        'created_by', 'applied_bill_id', 'status',
    ];

    protected $casts = ['amount' => 'decimal:2'];

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class);
    }

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }

    public function assignedUser(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_user_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function appliedBill(): BelongsTo
    {
        return $this->belongsTo(AbstractBill::class, 'applied_bill_id');
    }
}
