<?php

namespace App\Modules\Bidding\Models;

use Illuminate\Database\Eloquent\Model;

class Bid extends Model
{
    protected $fillable = ['project_id', 'subproject_id', 'vendor_id', 'title', 'reference_number',
        'due_date', 'quoted_amount', 'status', 'notes', 'created_by'];

    protected $casts = ['due_date' => 'date', 'quoted_amount' => 'decimal:2'];
}
