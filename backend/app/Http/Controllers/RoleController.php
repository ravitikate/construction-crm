<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Permission;
use App\Models\Role;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class RoleController extends Controller
{
    public function index()
    {
        return response()->json(
            Role::with('permissions:id,module,action,label,description')->withCount('users')->orderBy('name')->get()
        );
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:100',
            'description' => 'nullable|string|max:255',
            'permission_ids' => 'nullable|array',
            'permission_ids.*' => 'exists:permissions,id',
        ]);

        $role = Role::create([
            'name' => $data['name'],
            'slug' => Str::slug($data['name']).'-'.Str::lower(Str::random(4)),
            'description' => $data['description'] ?? null,
        ]);
        $role->permissions()->sync($data['permission_ids'] ?? []);

        return response()->json($role->load('permissions'), 201);
    }

    /** Update the permission matrix for a role (admin only — enforced by route permission). */
    public function update(Request $request, Role $role)
    {
        if ($role->is_protected) {
            return response()->json(['message' => 'This role is protected and cannot be edited.'], 422);
        }

        $data = $request->validate([
            'name' => 'required|string|max:100',
            'description' => 'nullable|string|max:255',
            'permission_ids' => 'nullable|array',
            'permission_ids.*' => 'exists:permissions,id',
        ]);

        $role->update(['name' => $data['name'], 'description' => $data['description'] ?? null]);
        if (array_key_exists('permission_ids', $data)) {
            $role->permissions()->sync($data['permission_ids'] ?? []);
        }

        return response()->json($role->load('permissions'));
    }

    public function destroy(Role $role)
    {
        if ($role->is_protected) {
            return response()->json(['message' => 'This role is protected and cannot be deleted.'], 422);
        }
        if ($role->users()->exists()) {
            return response()->json(['message' => 'Reassign users before deleting this role.'], 422);
        }
        $role->delete();
        return response()->json(['message' => 'Role deleted']);
    }

    /** Full permission catalogue grouped by module (for the Permissions screen). */
    public function permissions()
    {
        $perms = Permission::orderBy('id')->get();
        $grouped = $perms->groupBy('module')->map(fn ($items, $module) => [
            'module' => $module,
            'permissions' => $items->map(fn ($p) => [
                'id' => $p->id, 'action' => $p->action, 'label' => $p->label, 'description' => $p->description,
            ])->values(),
        ])->values();

        return response()->json(['modules' => $grouped]);
    }
}
