<?php

namespace App\Modules\Billing\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use App\Models\User;

class AbstractBill extends Model
{
    protected $fillable = [
        'abstract_number', 'work_order_id', 'ra_no', 'bill_date', 'status', 'current_level',
        'total_amount', 'gst_amount', 'gross_amount', 'advance_recovery', 'retention_amount',
        'hold_amount', 'debit_amount', 'net_payable', 'remarks', 'submitted_by', 'submitted_at',
    ];

    protected $casts = ['bill_date' => 'date', 'submitted_at' => 'datetime'];

    public function workOrder(): BelongsTo
    {
        return $this->belongsTo(WorkOrder::class);
    }

    public function items(): HasMany
    {
        return $this->hasMany(AbstractBillItem::class);
    }

    public function approvals(): HasMany
    {
        return $this->hasMany(AbstractApproval::class)->orderBy('level');
    }

    public function debitNote(): HasOne
    {
        return $this->hasOne(DebitNote::class);
    }

    public function holds(): HasMany
    {
        return $this->hasMany(BillHold::class);
    }

    public function invoices(): HasMany
    {
        return $this->hasMany(Invoice::class);
    }

    public function taxBills(): HasMany
    {
        return $this->hasMany(TaxBill::class, 'abstract_bill_id');
    }

    public function documents(): HasMany
    {
        return $this->hasMany(BillDocument::class);
    }

    public function messages(): HasMany
    {
        return $this->hasMany(BillMessage::class)->latest();
    }

    public function events(): HasMany
    {
        return $this->hasMany(BillEvent::class)->latest();
    }

    public function payments(): HasMany
    {
        return $this->hasMany(Payment::class);
    }

    public function submitter(): BelongsTo
    {
        return $this->belongsTo(User::class, 'submitted_by');
    }

    /** The approval row that is currently awaiting action. */
    public function currentApproval(): ?AbstractApproval
    {
        if ($this->status !== 'in_approval') {
            return null;
        }
        return $this->approvals->firstWhere('status', 'pending');
    }
}
