<?php

namespace App\Http\Controllers;

use App\Models\Department;
use App\Models\Designation;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

class EmployeeDirectoryController extends Controller
{
    private function currentTenantId(Request $request): int
    {
        return (int) ($request->user()?->tenant_id ?? 1);
    }

    public function departments(Request $request)
    {
        $tid = $this->currentTenantId($request);
        $counts = User::where('tenant_id', $tid)
            ->whereNotNull('department_id')
            ->selectRaw('department_id, COUNT(*) as cnt')
            ->groupBy('department_id')
            ->pluck('cnt', 'department_id');

        return Department::where('is_active', true)
            ->orderBy('name')
            ->get()
            ->map(function (Department $d) use ($counts) {
                $d->setAttribute('members_count', (int) ($counts[$d->id] ?? 0));
                return $d;
            });
    }

    public function designations(Request $request)
    {
        $tid = $this->currentTenantId($request);
        $counts = User::where('tenant_id', $tid)
            ->whereNotNull('designation_id')
            ->selectRaw('designation_id, COUNT(*) as cnt')
            ->groupBy('designation_id')
            ->pluck('cnt', 'designation_id');

        return Designation::where('is_active', true)
            ->orderBy('name')
            ->get()
            ->map(function (Designation $d) use ($counts) {
                $d->setAttribute('members_count', (int) ($counts[$d->id] ?? 0));
                return $d;
            });
    }

    public function addDepartment(Request $request)
    {
        $tid = $this->currentTenantId($request);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120', Rule::unique('departments', 'name')->where('tenant_id', $tid)],
        ]);
        $row = Department::create([...$data, 'tenant_id' => $tid]);
        $row->setAttribute('members_count', 0);
        return response()->json($row, 201);
    }

    public function addDesignation(Request $request)
    {
        $tid = $this->currentTenantId($request);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120', Rule::unique('designations', 'name')->where('tenant_id', $tid)],
        ]);
        $row = Designation::create([...$data, 'tenant_id' => $tid]);
        $row->setAttribute('members_count', 0);
        return response()->json($row, 201);
    }

    public function updateDepartment(Request $request, Department $department)
    {
        $tid = $this->currentTenantId($request);
        if ((int) $department->tenant_id !== $tid) {
            return response()->json(['message' => 'Department belongs to another company.'], 403);
        }
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120', Rule::unique('departments', 'name')->where('tenant_id', $tid)->ignore($department->id)],
        ]);
        $department->update($data);
        $department->setAttribute('members_count', User::where('tenant_id', $tid)->where('department_id', $department->id)->count());
        return response()->json($department);
    }

    public function updateDesignation(Request $request, Designation $designation)
    {
        $tid = $this->currentTenantId($request);
        if ((int) $designation->tenant_id !== $tid) {
            return response()->json(['message' => 'Designation belongs to another company.'], 403);
        }
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120', Rule::unique('designations', 'name')->where('tenant_id', $tid)->ignore($designation->id)],
        ]);
        $designation->update($data);
        $designation->setAttribute('members_count', User::where('tenant_id', $tid)->where('designation_id', $designation->id)->count());
        return response()->json($designation);
    }

    public function deleteDepartment(Request $request, Department $department)
    {
        $tid = $this->currentTenantId($request);
        if ((int) $department->tenant_id !== $tid) {
            return response()->json(['message' => 'Department belongs to another company.'], 403);
        }
        $count = User::where('tenant_id', $tid)->where('department_id', $department->id)->count();
        if ($count > 0) {
            return response()->json([
                'message' => "Cannot delete \"{$department->name}\" — it is assigned to {$count} member".($count === 1 ? '' : 's').'. Reassign them first.',
            ], 422);
        }
        $department->delete();
        return response()->json(['message' => 'Department deleted']);
    }

    public function deleteDesignation(Request $request, Designation $designation)
    {
        $tid = $this->currentTenantId($request);
        if ((int) $designation->tenant_id !== $tid) {
            return response()->json(['message' => 'Designation belongs to another company.'], 403);
        }
        $count = User::where('tenant_id', $tid)->where('designation_id', $designation->id)->count();
        if ($count > 0) {
            return response()->json([
                'message' => "Cannot delete \"{$designation->name}\" — it is assigned to {$count} member".($count === 1 ? '' : 's').'. Reassign them first.',
            ], 422);
        }
        $designation->delete();
        return response()->json(['message' => 'Designation deleted']);
    }
}
