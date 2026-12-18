<?php

namespace App\Modules\Planning\Models;

use Illuminate\Database\Eloquent\Model;

class PlanTask extends Model
{
    protected $fillable = ['project_id', 'subproject_id', 'title', 'start_date', 'end_date', 'progress', 'status', 'assigned_to'];

    protected $casts = ['start_date' => 'date', 'end_date' => 'date'];
}
