<?php

namespace App\Modules\Planning\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Planning\Models\PlanTask;
use Illuminate\Http\Request;

/**
 * Planning module (scaffold). Enable it in config/modules.php to expose /api/plan-tasks.
 */
class PlanTaskController extends Controller
{
    public function index(Request $request)
    {
        $q = PlanTask::query()->orderBy('start_date')->orderBy('id');
        if ($request->filled('project_id')) $q->where('project_id', $request->project_id);

        if ($this->shouldPaginate($request)) {
            return response()->json($this->paginateQuery($request, $q));
        }

        return response()->json($q->get());
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'project_id' => 'required|exists:projects,id',
            'subproject_id' => 'nullable|exists:subprojects,id',
            'title' => 'required|string|max:255',
            'start_date' => 'nullable|date',
            'end_date' => 'nullable|date|after_or_equal:start_date',
            'progress' => 'nullable|integer|min:0|max:100',
            'status' => 'nullable|in:pending,in_progress,done',
            'assigned_to' => 'nullable|exists:users,id',
        ]);
        return response()->json(PlanTask::create($data), 201);
    }

    public function update(Request $request, PlanTask $planTask)
    {
        $data = $request->validate([
            'title' => 'required|string|max:255',
            'progress' => 'nullable|integer|min:0|max:100',
            'status' => 'nullable|in:pending,in_progress,done',
        ]);
        $planTask->update($data);
        return response()->json($planTask);
    }

    public function destroy(PlanTask $planTask)
    {
        $planTask->delete();
        return response()->json(['message' => 'Deleted']);
    }
}
