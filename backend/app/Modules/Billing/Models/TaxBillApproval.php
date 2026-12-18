<?php
namespace App\Modules\Billing\Models;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
class TaxBillApproval extends Model
{
    protected $fillable=['tax_bill_id','level','approver_id','status','remarks','acted_at'];
    protected $casts=['acted_at'=>'datetime'];
    public function taxBill(): BelongsTo { return $this->belongsTo(TaxBill::class); }
    public function approver(): BelongsTo { return $this->belongsTo(User::class,'approver_id'); }
}
