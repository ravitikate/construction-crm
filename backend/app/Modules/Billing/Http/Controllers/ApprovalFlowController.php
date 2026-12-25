<?php

namespace App\Modules\Billing\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Billing\Models\ApprovalFlow;
use App\Modules\Billing\Models\ApprovalLevel;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class ApprovalFlowController extends Controller
{
    /**
     * GET ?project_id=&subproject_id=
     * Returns the flow that applies (subproject-specific, else project-level).
     */
    public function show(Request $request)
    {
        $data = $request->validate([
            'project_id' => 'required|exists:projects,id',
            'subproject_id' => 'nullable|exists:subprojects,id',
        ]);

        $flow = $this->resolveFlow($data['project_id'], $data['subproject_id'] ?? null);

        return response()->json([
            'flow' => $flow ? $this->present($flow) : null,
            'inherited_from_project' => $flow && $flow->subproject_id === null && ! empty($data['subproject_id']),
        ]);
    }

    /**
     * POST { project_id, subproject_id?, levels: [{ user_id, designation?, time_limit, time_unit }] }
     * Admin defines the approval sequence + per-level time (hours or days).
     * If subproject_id is null → applies to the whole project unless a
     * subproject-specific flow exists (provisioned separately).
     */
    public function store(Request $request)
    {
        $approvalRequired = $request->boolean('approval_required', true);
        $rules = [
            'project_id' => 'required|exists:projects,id',
            'subproject_id' => 'nullable|exists:subprojects,id',
            'approval_required' => 'nullable|boolean',
        ];
        if ($approvalRequired) {
            $rules['levels'] = 'required|array|min:1';
            $rules['levels.*.user_id'] = 'required|exists:users,id|distinct';
            $rules['levels.*.designation'] = 'nullable|string|max:100';
            $rules['levels.*.time_limit'] = 'required|integer|min:1';
            $rules['levels.*.time_unit'] = 'required|in:hours,days';
        } else {
            $rules['levels'] = 'nullable|array';
        }
        $data = $request->validate($rules, [
            'levels.*.user_id.distinct' => 'The same person cannot be assigned to multiple approval levels.',
        ]);

        return DB::transaction(function () use ($data, $approvalRequired) {
            $flow = ApprovalFlow::updateOrCreate(
                ['project_id' => $data['project_id'], 'subproject_id' => $data['subproject_id'] ?? null],
                ['approval_required' => $approvalRequired]
            );
            $flow->levels()->delete();

            if ($approvalRequired) {
                foreach (array_values($data['levels'] ?? []) as $i => $lvl) {
                    ApprovalLevel::create([
                        'approval_flow_id' => $flow->id,
                        'level' => $i + 1,
                        'user_id' => $lvl['user_id'],
                        'designation' => $lvl['designation'] ?? null,
                        'time_limit' => $lvl['time_limit'],
                        'time_unit' => $lvl['time_unit'],
                    ]);
                }
            }

            return response()->json($this->present($flow->fresh('levels.user')), 201);
        });
    }

    public function destroy(ApprovalFlow $approvalFlow)
    {
        $approvalFlow->delete();
        return response()->json(['message' => 'Approval flow removed']);
    }

    private function resolveFlow(int $projectId, ?int $subprojectId): ?ApprovalFlow
    {
        $query = ApprovalFlow::with(['levels.user:id,name,email,designation_id', 'levels.user.designation:id,name']);
        if ($subprojectId) {
            $sub = (clone $query)->where('project_id', $projectId)->where('subproject_id', $subprojectId)->first();
            if ($sub) {
                return $sub;
            }
        }
        return $query->where('project_id', $projectId)->whereNull('subproject_id')->first();
    }

    private function present(ApprovalFlow $flow): array
    {
        return [
            'id' => $flow->id,
            'project_id' => $flow->project_id,
            'subproject_id' => $flow->subproject_id,
            'approval_required' => (bool) ($flow->approval_required ?? true),
            'levels' => $flow->levels->map(fn ($l) => [
                'id' => $l->id, 'level' => $l->level, 'user_id' => $l->user_id,
                'user' => $l->user ? ['id' => $l->user->id, 'name' => $l->user->name, 'email' => $l->user->email] : null,
                'designation' => $l->designation, 'time_limit' => $l->time_limit, 'time_unit' => $l->time_unit,
            ])->values(),
        ];
    }
}
