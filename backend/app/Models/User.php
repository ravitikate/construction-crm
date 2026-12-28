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
        'tenant_id', 'name', 'username', 'email', 'phone', 'signature_path', 'password', 'role_id',
        'user_type', 'vendor_id', 'client_id', 'billing_company_id', 'is_active', 'can_instance_debit', 'department_id', 'designation_id',
    ];

    protected $appends = ['signature_url'];

    public function getSignatureUrlAttribute(): ?string
    {
        if (! $this->signature_path) {
            return null;
        }
        if (str_starts_with($this->signature_path, 'http')) {
            return $this->signature_path;
        }
        return rtrim((string) config('app.url'), '/').'/storage/'.ltrim($this->signature_path, '/');
    }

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

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(SaasTenant::class, 'tenant_id');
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

    public function isSuperAdmin(): bool
    {
        return $this->user_type === 'admin' || ($this->tenant_id === null && optional($this->role)->slug === 'super-admin');
    }

    public function isAdmin(): bool
    {
        return $this->isSuperAdmin() || optional($this->role)->slug === 'company-admin';
    }

    /** Effective module flags for this user's company (plan + overrides intersected with global registry). */
    public function effectiveModules(): array
    {
        $global = \App\Support\ModuleRegistry::flags();
        if ($this->isSuperAdmin() || ! $this->tenant_id) {
            return $global;
        }

        $tenant = $this->relationLoaded('tenant') ? $this->tenant : $this->tenant()->with('plan')->first();
        if (! $tenant) {
            return $global;
        }

        $planMods = is_array($tenant->plan?->modules) ? $tenant->plan->modules : [];
        $overrides = is_array($tenant->modules_override) ? $tenant->modules_override : [];

        $effective = [];
        foreach ($global as $key => $globallyEnabled) {
            if ($key === 'core') {
                $effective[$key] = true;
                continue;
            }
            if (array_key_exists($key, $overrides)) {
                $effective[$key] = (bool) $overrides[$key];
            } else {
                $effective[$key] = (bool) $globallyEnabled && in_array($key, $planMods, true);
            }
        }
        return $effective;
    }

    /** Does this user's role grant the given module.action permission? */
    public function hasPermission(string $module, string $action): bool
    {
        if ($this->isSuperAdmin()) {
            return true;
        }
        if ($module === 'saas') {
            return false;
        }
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
