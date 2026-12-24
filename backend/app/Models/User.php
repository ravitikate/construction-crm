<?php

namespace App\Models;

use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Sanctum\HasApiTokens;
use App\Models\Role;

class User extends Authenticatable
{
    use HasApiTokens, HasFactory, Notifiable;

    protected $fillable = [
        'name', 'username', 'email', 'phone', 'password', 'role_id',
        'user_type', 'vendor_id', 'client_id', 'billing_company_id', 'is_active', 'can_instance_debit', 'department_id', 'designation_id',
    ];

    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'is_active' => 'boolean',
            'can_instance_debit' => 'boolean',
        ];
    }

    public function department(): BelongsTo { return $this->belongsTo(Department::class); }

    public function designation(): BelongsTo { return $this->belongsTo(Designation::class); }

    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class);
    }

    public function vendor(): BelongsTo
    {
        return $this->belongsTo(Vendor::class);
    }

    public function client(): BelongsTo
    {
        return $this->belongsTo(Client::class);
    }

    public function billingCompany(): BelongsTo
    {
        return $this->belongsTo(BillingCompany::class);
    }

    public function subprojects(): BelongsToMany
    {
        return $this->belongsToMany(Subproject::class);
    }

    public function isAdmin(): bool
    {
        return $this->user_type === 'admin' || optional($this->role)->slug === 'super-admin';
    }

    /** Does this user's role grant the given module.action permission? */
    public function hasPermission(string $module, string $action): bool
    {
        if ($this->isAdmin()) {
            return true;
        }
        $role = $this->role;
        if (! $role) {
            return false;
        }
        return $role->permissions->contains(fn ($p) => $p->module === $module && $p->action === $action);
    }
}
