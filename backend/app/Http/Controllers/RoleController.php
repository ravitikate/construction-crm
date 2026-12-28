<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Permission;
use App\Models\Role;
use Illuminate\Http\Request;
use Illuminate\Support\Str;

class RoleController extends Controller
{
    /** Map each fine-grained permission module to its owning top-level SaaS module key. */
    private const PERMISSION_OWNER_MODULE = [
        'dashboard' => 'core',
        'custom_dashboard' => 'core',
        'custom_notifications' => 'core',
        'projects' => 'core',
        'subprojects' => 'core',
        'clients' => 'core',
        'vendors' => 'core',
        'billing_companies' => 'core',
        'products' => 'core',
        'members' => 'core',
        'budgets' => 'estimate',
        'wbs' => 'estimate',
        'work_orders' => 'order',
        'purchase_orders' => 'order',
        'date_extensions' => 'order',
        'bills' => 'billing',
        'tax_bills' => 'billing',
        'approvals' => 'billing',
        'approval_flows' => 'billing',
        'debits' => 'billing',
        'instance_debits' => 'billing',
        'payments' => 'account',
        'masters' => 'settings',
        'permissions' => 'settings',
        'activity_logs' => 'settings',
        'branding' => 'settings',
        'display_settings' => 'settings',
        'notification_settings' => 'settings',
        'email_templates' => 'settings',
        'modules' => 'settings',
        'bidding' => 'bidding',
        'planning' => 'planning',
        'saas' => 'saas',
    ];

    private function currentTenantId(Request $request): int
    {
        return (int) ($request->user()?->tenant_id ?? 1);
    }

    /** Return permission modules allowed for the current user's company (based on assigned SaaS modules). */
    private function allowedPermissionModules(Request $request): ?array
    {
        $user = $request->user();
        if (! $user || $user->isSuperAdmin()) {
            return null; // unrestricted
        }
        $effective = $user->effectiveModules();
        $allowed = [];
        foreach (Permission::query()->distinct()->pluck('module') as $permModule) {
            if ($permModule === 'saas') {
                continue;
            }
            $owner = self::PERMISSION_OWNER_MODULE[$permModule] ?? $permModule;
            // Core & settings always allowed unless explicitly switched off
            if ($owner === 'core' || $owner === 'settings') {
                if (! array_key_exists($owner, $effective) || $effective[$owner]) {
                    $allowed[] = $permModule;
                }
                continue;
            }
            if (! empty($effective[$owner])) {
                $allowed[] = $permModule;
            }
        }
        return $allowed;
    }

    /** Return permission IDs allowed for the current user's company (based on assigned modules). */
    private function allowedPermissionIds(Request $request, array $requestedIds): array
    {
        $allowedModules = $this->allowedPermissionModules($request);
        if ($allowedModules === null) {
            return $requestedIds;
        }
        return Permission::whereIn('id', $requestedIds)
            ->where('module', '!=', 'saas')
            ->whereIn('module', $allowedModules)
            ->pluck('id')
            ->all();
    }

    public function index(Request $request)
    {
        $user = $request->user();
        $tid = $this->currentTenantId($request);
        $compact = $request->boolean('compact');

        $query = Role::query()
            ->withCount(['users' => fn ($q) => $q->where('tenant_id', $tid)])
            ->orderBy('name');

        if (! $compact) {
            $query->with('permissions:id,module,action,label,description');
        }

        if ($user && $user->isSuperAdmin()) {
            $query->where(fn ($q) => $q->where('tenant_id', $tid)->orWhere('slug', 'super-admin'));
        } else {
            $query->where('tenant_id', $tid)->where('slug', '!=', 'super-admin');
        }

        return response()->json($query->get());
    }

    public function store(Request $request)
    {
        $tid = $this->currentTenantId($request);
        $data = $request->validate([
            'name' => 'required|string|max:100',
            'description' => 'nullable|string|max:255',
            'permission_ids' => 'nullable|array',
            'permission_ids.*' => 'exists:permissions,id',
        ]);

        $role = Role::create([
            'tenant_id' => $tid,
            'name' => $data['name'],
            'slug' => Str::slug($data['name']).'-'.Str::lower(Str::random(4)),
            'description' => $data['description'] ?? null,
        ]);
        $permIds = $this->allowedPermissionIds($request, $data['permission_ids'] ?? []);
        $role->permissions()->sync($permIds);

        return response()->json($role->load('permissions'), 201);
    }

    /** Update the permission matrix for a role (scoped to current company). */
    public function update(Request $request, Role $role)
    {
        $tid = $this->currentTenantId($request);
        if ((int) $role->tenant_id !== $tid && ! ($request->user()?->isSuperAdmin() && $role->slug === 'super-admin')) {
            return response()->json(['message' => 'You can only manage roles belonging to your own company.'], 403);
        }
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
            $permIds = $this->allowedPermissionIds($request, $data['permission_ids'] ?? []);
            $role->permissions()->sync($permIds);
        }

        return response()->json($role->load('permissions'));
    }

    public function destroy(Request $request, Role $role)
    {
        $tid = $this->currentTenantId($request);
        if ((int) $role->tenant_id !== $tid) {
            return response()->json(['message' => 'You can only delete roles belonging to your own company.'], 403);
        }
        if ($role->is_protected) {
            return response()->json(['message' => 'This role is protected and cannot be deleted.'], 422);
        }
        if ($role->users()->exists()) {
            return response()->json(['message' => 'Reassign users before deleting this role.'], 422);
        }
        $role->delete();
        return response()->json(['message' => 'Role deleted']);
    }

    /** Permission catalogue grouped by module (filtered to company's assigned modules). */
    public function permissions(Request $request)
    {
        $user = $request->user();
        $q = Permission::orderBy('id');

        $allowedModules = $this->allowedPermissionModules($request);
        if ($allowedModules !== null) {
            $q->where('module', '!=', 'saas')->whereIn('module', $allowedModules);
        }

        $perms = $q->get();
        $grouped = $perms->groupBy('module')->map(fn ($items, $module) => [
            'module' => $module,
            'permissions' => $items->map(fn ($p) => [
                'id' => $p->id, 'action' => $p->action, 'label' => $p->label, 'description' => $p->description,
            ])->values(),
        ])->values();

        return response()->json(['modules' => $grouped]);
    }
}
