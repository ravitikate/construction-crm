<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Project extends Model
{
    protected $fillable = ['name', 'short_code', 'location', 'location_id', 'building_type_id', 'construction_type_id', 'client_id', 'description', 'status', 'is_active'];

    protected $casts = ['is_active' => 'boolean'];

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function subprojects(): HasMany
    {
        return $this->hasMany(Subproject::class);
    }
}
