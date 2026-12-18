<?php
namespace App\Modules\Billing\Models;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
class TaxBill extends Model
{
    protected $fillable = ['abstract_bill_id','bill_number','invoice_number','invoice_date','taxable_amount','gst_amount','total_amount','status','current_level','submitted_by','submitted_at'];
    protected $casts = ['invoice_date'=>'date','submitted_at'=>'datetime'];
    public function abstract(): BelongsTo { return $this->belongsTo(AbstractBill::class,'abstract_bill_id'); }
    public function approvals(): HasMany { return $this->hasMany(TaxBillApproval::class)->orderBy('level'); }
}
