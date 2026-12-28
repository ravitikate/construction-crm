<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;

class AuthController extends Controller
{
    public function login(Request $request)
    {
        $data = $request->validate([
            'username' => 'required|string',
            'password' => 'required|string',
        ]);

        $user = User::where('username', $data['username'])
            ->orWhere('email', $data['username'])
            ->first();

        if (! $user || ! Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages(['username' => 'These credentials do not match our records.']);
        }
        if (! $user->is_active) {
            throw ValidationException::withMessages(['username' => 'This account is deactivated. Contact your administrator.']);
        }

        $token = $user->createToken('web')->plainTextToken;

        return response()->json([
            'token' => $token,
            'user' => $this->payload($user),
        ]);
    }

    public function me(Request $request)
    {
        return response()->json(['user' => $this->payload($request->user())]);
    }

    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()?->delete();
        return response()->json(['message' => 'Logged out']);
    }

    public static function payload(User $user): array
    {
        $user->loadMissing('role.permissions', 'tenant.plan', 'vendor', 'client', 'billingCompany', 'department', 'designation');
        $permissions = $user->isSuperAdmin()
            ? [['module' => '*', 'action' => '*']]
            : $user->role?->permissions->map(fn ($p) => ['module' => $p->module, 'action' => $p->action])->values()->all() ?? [];

        return [
            'id' => $user->id,
            'name' => $user->name,
            'username' => $user->username,
            'email' => $user->email,
            'phone' => $user->phone,
            'user_type' => $user->user_type,
            'tenant_id' => $user->tenant_id,
            'tenant_name' => $user->tenant?->company_name,
            'tenant_logo_url' => $user->tenant?->logo_url,
            'signature_url' => $user->signature_url,
            'is_super_admin' => $user->isSuperAdmin(),
            'is_admin' => $user->isAdmin(),
            'can_instance_debit' => (bool) $user->can_instance_debit,
            'department_id' => $user->department_id, 'department' => $user->department?->name,
            'designation_id' => $user->designation_id, 'designation' => $user->designation?->name,
            'role' => $user->role ? ['id' => $user->role->id, 'name' => $user->role->name, 'slug' => $user->role->slug] : null,
            'vendor_id' => $user->vendor_id,
            'client_id' => $user->client_id,
            'billing_company_id' => $user->billing_company_id,
            'permissions' => $permissions,
            'modules' => $user->effectiveModules(),
        ];
    }
}
