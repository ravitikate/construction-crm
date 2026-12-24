<?php

namespace App\Modules\Billing\Models;

use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class BillDocument extends Model
{
    protected $fillable = [
        'abstract_bill_id', 'invoice_id', 'document_type', 'document_name',
        'original_name', 'file_path', 'mime_type', 'file_size', 'uploaded_by',
    ];

    protected $casts = ['file_size' => 'integer'];

    public function abstract(): BelongsTo
    {
        return $this->belongsTo(AbstractBill::class, 'abstract_bill_id');
    }

    public function invoice(): BelongsTo
    {
        return $this->belongsTo(Invoice::class);
    }

    public function uploader(): BelongsTo
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }
}
