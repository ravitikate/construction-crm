<?php

namespace App\Http\Controllers;

use App\Models\Department;
use App\Models\Designation;
use App\Models\User;
use Illuminate\Http\Request;

class EmployeeDirectoryController extends Controller
{
    public function departments()
    {
        $counts = User::whereNotNull('department_id')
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

    public function designations()
    {
        $counts = User::whereNotNull('designation_id')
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
        $data = $request->validate(['name' => 'required|string|max:120|unique:departments,name']);
        $row = Department::create($data);
        $row->setAttribute('members_count', 0);
        return response()->json($row, 201);
    }

    public function addDesignation(Request $request)
    {
        $data = $request->validate(['name' => 'required|string|max:120|unique:designations,name']);
        $row = Designation::create($data);
        $row->setAttribute('members_count', 0);
        return response()->json($row, 201);
    }

    public function updateDepartment(Request $request, Department $department)
    {
        $data = $request->validate(['name' => 'required|string|max:120|unique:departments,name,'.$department->id]);
        $department->update($data);
        $department->setAttribute('members_count', User::where('department_id', $department->id)->count());
        return response()->json($department);
    }

    public function updateDesignation(Request $request, Designation $designation)
    {
        $data = $request->validate(['name' => 'required|string|max:120|unique:designations,name,'.$designation->id]);
        $designation->update($data);
        $designation->setAttribute('members_count', User::where('designation_id', $designation->id)->count());
        return response()->json($designation);
    }

    public function deleteDepartment(Department $department)
    {
        $count = User::where('department_id', $department->id)->count();
        if ($count > 0) {
            return response()->json([
                'message' => "Cannot delete \"{$department->name}\" — it is assigned to {$count} member".($count === 1 ? '' : 's').'. Reassign them first.',
            ], 422);
        }
        $department->delete();
        return response()->json(['message' => 'Department deleted']);
    }

    public function deleteDesignation(Designation $designation)
    {
        $count = User::where('designation_id', $designation->id)->count();
        if ($count > 0) {
            return response()->json([
                'message' => "Cannot delete \"{$designation->name}\" — it is assigned to {$count} member".($count === 1 ? '' : 's').'. Reassign them first.',
            ], 422);
        }
        $designation->delete();
        return response()->json(['message' => 'Designation deleted']);
    }
}
