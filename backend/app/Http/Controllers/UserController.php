<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class UserController extends Controller
{
    /** Members = employees & users; each has name, role, email, phone, username, password. */
    public function index(Request $request)
    {
        $q = User::with('role:id,name,slug', 'vendor:id,name', 'client:id,name', 'department:id,name', 'designation:id,name')->orderBy('name')->orderBy('id');
        $authUser = $request->user();
        if ($authUser) {
            $q->where('tenant_id', $authUser->tenant_id ?? 1);
        }
        if ($request->filled('ids')) {
            $ids = array_filter(explode(',', (string) $request->query('ids')), fn ($id) => ctype_digit($id));
            $q->whereIn('id', $ids);
        }
        if ($request->filled('search')) {
            $s = $request->search;
            $q->where(fn ($w) => $w->where('name', 'like', "%{$s}%")->orWhere('email', 'like', "%{$s}%")->orWhere('username', 'like', "%{$s}%"));
        }
        if ($request->filled('user_type')) {
            if ($request->user_type === 'team') {
                $q->whereIn('user_type', ['employee', 'admin']);
            } elseif ($request->user_type !== 'all') {
                $q->where('user_type', $request->user_type);
            }
        }
        if ($this->shouldPaginate($request)) {
            $page = $this->paginateQuery($request, $q);
            $page->through(fn ($u) => $this->present($u));

            return response()->json($page);
        }

        return response()->json($q->get()->map(fn ($u) => $this->present($u)));
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'role_id' => 'nullable|exists:roles,id',
            'email' => 'nullable|email|max:255',
            'phone' => 'nullable|string|max:30',
            'username' => 'required|string|max:60|unique:users,username',
            'password' => 'required|string|min:6',
            'user_type' => 'nullable|in:admin,employee,vendor,client,billing_company',
            'vendor_id' => 'nullable|exists:vendors,id',
            'client_id' => 'nullable|exists:clients,id',
            'billing_company_id' => 'nullable|exists:billing_companies,id',
            'department_id' => 'nullable|exists:departments,id',
            'designation_id' => 'nullable|exists:designations,id',
            'can_instance_debit' => 'nullable|boolean',
            'signature' => 'nullable|image|mimes:png,jpg,jpeg,webp|max:2048',
        ]);

        $signaturePath = $request->hasFile('signature')
            ? $request->file('signature')->store('signatures', 'public')
            : null;
        unset($data['signature']);

        $authUser = $request->user();
        $user = User::create([
            ...$data,
            'signature_path' => $signaturePath,
            'tenant_id' => ($authUser && ! $authUser->isSuperAdmin()) ? $authUser->tenant_id : ($data['tenant_id'] ?? ($authUser?->tenant_id ?? 1)),
            'password' => Hash::make($data['password']),
            'user_type' => $data['user_type'] ?? 'employee',
            'is_active' => true,
        ]);
        \App\Services\ActivityLogger::log('user.created', "User {$user->name} ({$user->username}) created", $user);

        return response()->json($this->present($user->fresh(['role','department','designation'])), 201);
    }

    public function update(Request $request, User $user)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'role_id' => 'nullable|exists:roles,id',
            'email' => 'nullable|email|max:255',
            'phone' => 'nullable|string|max:30',
            'username' => ['required', 'string', 'max:60', Rule::unique('users', 'username')->ignore($user->id)],
            'password' => 'nullable|string|min:6',
            'is_active' => 'nullable|boolean',
            'can_instance_debit' => 'nullable|boolean',
            'department_id' => 'nullable|exists:departments,id',
            'designation_id' => 'nullable|exists:designations,id',
            'signature' => 'nullable|image|mimes:png,jpg,jpeg,webp|max:2048',
        ]);

        if ($request->hasFile('signature')) {
            $data['signature_path'] = $request->file('signature')->store('signatures', 'public');
        }
        unset($data['signature']);

        if (empty($data['password'])) {
            unset($data['password']);
        } else {
            $data['password'] = Hash::make($data['password']);
        }

        $user->update($data);
        \App\Services\ActivityLogger::log('user.updated', "User {$user->name} updated", $user);
        return response()->json($this->present($user->fresh(['role','department','designation'])));
    }

    /**
     * A member assigned to towers, with bills or approval history cannot be
     * deleted (their history would vanish) — deactivate the account instead.
     */
    public function destroy(User $user)
    {
        if ($user->id === request()->user()->id) {
            return response()->json(['message' => 'You cannot delete your own account.'], 422);
        }

        $usage = ['towers' => $user->subprojects()->count()];
        $usage = \App\Support\ModuleHooks::run('users.usage', ['user' => $user, 'usage' => $usage])['usage'] ?? $usage;

        if (array_sum($usage) > 0) {
            $parts = collect($usage)->filter()->map(fn ($n, $k) => "{$n} {$k}")->implode(', ');
            return response()->json([
                'message' => "This member is in use ({$parts}) and cannot be deleted. Deactivate the account instead.",
                'usage' => $usage,
            ], 422);
        }

        $user->tokens()->delete();
        $user->delete();
        \App\Services\ActivityLogger::log('user.deleted', "User {$user->name} deleted", $user);
        return response()->json(['message' => 'User deleted']);
    }

    private function present(User $u): array
    {
        return [
            'id' => $u->id,
            'name' => $u->name,
            'username' => $u->username,
            'email' => $u->email,
            'phone' => $u->phone,
            'signature_url' => $u->signature_url,
            'user_type' => $u->user_type,
            'is_active' => $u->is_active,
            'can_instance_debit' => (bool) $u->can_instance_debit,
            'department_id' => $u->department_id, 'department' => $u->department?->name,
            'designation_id' => $u->designation_id, 'designation' => $u->designation?->name,
            'role_id' => $u->role_id,
            'role' => $u->role ? ['id' => $u->role->id, 'name' => $u->role->name, 'slug' => $u->role->slug] : null,
            'vendor' => $u->vendor ? ['id' => $u->vendor->id, 'name' => $u->vendor->name] : null,
            'client' => $u->client ? ['id' => $u->client->id, 'name' => $u->client->name] : null,
        ];
    }
}
