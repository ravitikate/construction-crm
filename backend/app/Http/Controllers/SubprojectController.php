<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Project;
use App\Models\Subproject;
use App\Support\ModuleHooks;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

class SubprojectController extends Controller
{
    public function index(Request $request)
    {
        $q = Subproject::with(['project:id,name,short_code,building_type_id', 'members:id,name,email,user_type,role_id', 'members.role:id,name'])
            ->orderBy('name')->orderBy('id');
        if ($request->filled('id')) {
            $q->whereKey($request->query('id'));
        }
        if ($request->filled('project_id')) {
            $q->where('project_id', $request->project_id);
        }
        if ($request->filled('building_type_id')) {
            $buildingTypeId = $request->integer('building_type_id');
            $q->where(fn ($w) => $w
                ->where('building_type_id', $buildingTypeId)
                ->orWhereHas('project', fn ($project) => $project->where('building_type_id', $buildingTypeId)));
        }
        if ($request->filled('search')) {
            $s = $request->search;
            $q->where('name', 'like', "%{$s}%");
        }
        if ($this->shouldPaginate($request)) {
            $page = $this->paginateQuery($request, $q)->toArray();
            $items = collect($page['data']);
            $headMap = DB::table('subproject_budget_heads')
                ->whereIn('subproject_id', $items->pluck('id'))
                ->get(['subproject_id', 'budget_head_id'])
                ->groupBy('subproject_id');
            $approvalMap = $this->loadApprovalLevelsMap($items->pluck('id')->all(), $items->pluck('project_id')->unique()->all());
            $page['data'] = $items->map(function ($item) use ($headMap, $approvalMap) {
                $item['budget_head_ids'] = ($headMap[$item['id']] ?? collect())->pluck('budget_head_id')->map(fn ($id) => (int) $id)->values()->all();
                $item['approval_levels'] = $approvalMap[$item['id']] ?? $approvalMap['project:'.$item['project_id']] ?? [];
                return $item;
            })->values()->all();
            return response()->json($page);
        }

        $subs = $q->get();
        $headMap = DB::table('subproject_budget_heads')
            ->whereIn('subproject_id', $subs->pluck('id'))
            ->get(['subproject_id', 'budget_head_id'])
            ->groupBy('subproject_id');
        $approvalMap = $this->loadApprovalLevelsMap($subs->pluck('id')->all(), $subs->pluck('project_id')->unique()->all());
        foreach ($subs as $sub) {
            $sub->setAttribute('budget_head_ids', ($headMap[$sub->id] ?? collect())->pluck('budget_head_id')->map(fn ($id) => (int) $id)->values()->all());
            $sub->setAttribute('approval_levels', $approvalMap[$sub->id] ?? $approvalMap['project:'.$sub->project_id] ?? []);
        }
        return response()->json($subs);
    }

    private function loadApprovalLevelsMap(array $subIds, array $projectIds): array
    {
        if (empty($subIds) && empty($projectIds)) {
            return [];
        }
        if (! Schema::hasTable('approval_flows') || ! Schema::hasTable('approval_levels')) {
            return [];
        }

        $flows = DB::table('approval_flows')
            ->where(function ($q) use ($subIds, $projectIds) {
                if (! empty($subIds)) {
                    $q->whereIn('subproject_id', $subIds);
                }
                if (! empty($projectIds)) {
                    $q->orWhere(function ($pq) use ($projectIds) {
                        $pq->whereNull('subproject_id')->whereIn('project_id', $projectIds);
                    });
                }
            })
            ->get(['id', 'project_id', 'subproject_id', 'approval_required']);

        if ($flows->isEmpty()) {
            return [];
        }

        $levels = DB::table('approval_levels as afl')
            ->leftJoin('users as u', 'u.id', '=', 'afl.user_id')
            ->leftJoin('roles as r', 'r.id', '=', 'u.role_id')
            ->whereIn('afl.approval_flow_id', $flows->pluck('id'))
            ->orderBy('afl.level')
            ->get([
                'afl.approval_flow_id',
                'afl.level',
                'afl.user_id',
                'afl.designation',
                'afl.time_limit',
                'afl.time_unit',
                'u.name as user_name',
                'r.name as role_name',
            ])
            ->groupBy('approval_flow_id');

        $map = [];
        foreach ($flows as $flow) {
            $key = $flow->subproject_id ? (int) $flow->subproject_id : 'project:'.$flow->project_id;
            $map[$key] = ($levels[$flow->id] ?? collect())->map(fn ($lvl) => [
                'level' => (int) $lvl->level,
                'user_id' => (int) $lvl->user_id,
                'user_name' => $lvl->user_name,
                'role' => $lvl->role_name ?: $lvl->designation ?: null,
                'time_limit' => (int) $lvl->time_limit,
                'time_unit' => $lvl->time_unit,
            ])->values()->all();
        }

        return $map;
    }

    /**
     * GET /subprojects/code-options?project_id=…&q=…
     * Dependency dropdown: codes already used on the selected project (and, if
     * `q` is given, other projects' codes) so the user can pick an existing
     * code instead of retyping it.
     */
    public function codeOptions(Request $request)
    {
        $q = Subproject::query()->select('code')->whereNotNull('code')->where('code', '!=', '');
        if ($request->filled('project_id')) {
            $q->where('project_id', $request->project_id);
        }
        if ($request->filled('q')) {
            $q->where('code', 'like', '%'.strtoupper(trim($request->q)).'%');
        }
        $codes = $q->distinct()->orderBy('code')->pluck('code')->values();

        return response()->json(['codes' => $codes]);
    }

    /**
     * GET /subprojects/{subproject}/details — same payload shape as project details,
     * scoped to one tower.
     */
    public function details(Request $request, Subproject $subproject)
    {
        abort_if($request->user()->user_type === 'vendor', 403, 'Subproject details are not available to vendor accounts.');
        abort_unless($request->user()->hasPermission('subprojects', 'view'), 403, "You don't have permission to view tower details.");

        $subproject->load([
            'project:id,name,short_code,location',
            'members:id,name,email,user_type,role_id,department_id,designation_id',
            'members.role:id,name',
            'members.department:id,name',
            'members.designation:id,name',
        ]);
        $approvalMap = $this->loadApprovalLevelsMap([$subproject->id], [$subproject->project_id]);
        $subproject->setAttribute('approval_levels', $approvalMap[$subproject->id] ?? $approvalMap['project:'.$subproject->project_id] ?? []);

        $payload = [
            'project' => null,
            'subproject' => $subproject,
            'budget_heads' => [],
            'work_orders' => [],
            'purchase_orders' => [],
            'bills' => [],
            'vendors' => [],
            'charts' => [],
            'totals' => [
                'budget' => 0, 'committed_wo' => 0, 'committed_po' => 0,
                'actual_billed' => 0, 'paid' => 0, 'net_payable' => 0,
            ],
        ];

        $payload = ModuleHooks::run('subprojects.details', $payload, $payload);

        \App\Services\ActivityLogger::log('subproject.viewed', "Tower details viewed: {$subproject->name}", $subproject);

        return response()->json($payload);
    }

    /**
     * member_ids: users assigned to this subproject.
     * copy_to_subproject_ids: "assign same members to other towers/subprojects" option.
     */
    public function store(Request $request)
    {
        $data = $request->validate([
            'project_id' => 'required|exists:projects,id',
            'name' => 'required|string|max:255',
            'code' => 'nullable|string|max:50',
            'location' => 'nullable|string|max:255',
            'building_type_id' => 'required|integer',
            'construction_type_id' => 'required|integer',
            'budget_head_ids' => 'required|array|min:1',
            'budget_head_ids.*' => 'integer',
            'copy_budget_heads_to_subproject_ids' => 'nullable|array',
            'copy_budget_heads_to_subproject_ids.*' => 'exists:subprojects,id',
            'member_ids' => 'nullable|array',
            'member_ids.*' => 'exists:users,id',
            'copy_to_subproject_ids' => 'nullable|array',
            'copy_to_subproject_ids.*' => 'exists:subprojects,id',
        ]);

        $headIds = collect($data['budget_head_ids'] ?? [])->map(fn ($id) => (int) $id)->filter()->unique()->values()->all();
        $project = Project::findOrFail($data['project_id']);
        $effectiveBtId = $project->building_type_id ? (int) $project->building_type_id : (int) $data['building_type_id'];
        $effectiveCtId = $project->construction_type_id ? (int) $project->construction_type_id : (int) $data['construction_type_id'];
        $this->assertHeadsMatchProjectOrBuildingType($project, $effectiveBtId, $headIds);

        return DB::transaction(function () use ($data, $headIds, $effectiveBtId, $effectiveCtId) {
            $sub = Subproject::create([
                'project_id' => $data['project_id'],
                'name' => $data['name'],
                'code' => $data['code'] ?? null,
                'location' => $data['location'] ?? null,
                'building_type_id' => $effectiveBtId,
                'construction_type_id' => $effectiveCtId,
            ]);
            $this->syncBudgetHeads($sub->id, $headIds);
            $sub->setAttribute('budget_head_ids', $headIds);

            // "Assign same budget heads to other towers"
            foreach ($data['copy_budget_heads_to_subproject_ids'] ?? [] as $otherId) {
                $other = Subproject::where('project_id', $data['project_id'])->find($otherId);
                if ($other) {
                    $this->syncBudgetHeadsWithoutDetaching($other->id, $headIds);
                }
            }

            $memberIds = $data['member_ids'] ?? [];
            $sub->members()->sync($memberIds);

            // "Assign same members to other towers"
            foreach ($data['copy_to_subproject_ids'] ?? [] as $otherId) {
                $other = Subproject::where('project_id', $data['project_id'])->find($otherId);
                if ($other) {
                    $other->members()->syncWithoutDetaching($memberIds);
                }
            }

            \App\Services\ActivityLogger::log('subproject.created', "Tower {$sub->name} created", $sub);

            return response()->json($sub->load('members:id,name,email,user_type', 'project:id,name'), 201);
        });
    }

    public function update(Request $request, Subproject $subproject)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'code' => 'nullable|string|max:50',
            'location' => 'nullable|string|max:255',
            'building_type_id' => 'sometimes|required|integer',
            'construction_type_id' => 'sometimes|required|integer',
            'budget_head_ids' => 'sometimes|required|array|min:1',
            'budget_head_ids.*' => 'integer',
            'copy_budget_heads_to_subproject_ids' => 'nullable|array',
            'copy_budget_heads_to_subproject_ids.*' => 'exists:subprojects,id',
            'member_ids' => 'nullable|array',
            'member_ids.*' => 'exists:users,id',
            'copy_to_subproject_ids' => 'nullable|array',
            'copy_to_subproject_ids.*' => 'exists:subprojects,id',
            'is_active' => 'nullable|boolean',
        ]);

        $hasHeads = array_key_exists('budget_head_ids', $data);
        $headIds = collect($data['budget_head_ids'] ?? [])->map(fn ($id) => (int) $id)->filter()->unique()->values()->all();
        $project = Project::find($subproject->project_id);
        $effectiveBtId = $project?->building_type_id
            ? (int) $project->building_type_id
            : (isset($data['building_type_id']) ? (int) $data['building_type_id'] : ($subproject->building_type_id ? (int) $subproject->building_type_id : null));
        if ($project?->building_type_id) {
            $data['building_type_id'] = (int) $project->building_type_id;
        }
        if ($project?->construction_type_id) {
            $data['construction_type_id'] = (int) $project->construction_type_id;
        }
        if ($hasHeads && $effectiveBtId) {
            $this->assertHeadsMatchProjectOrBuildingType($project, $effectiveBtId, $headIds);
        }

        return DB::transaction(function () use ($data, $subproject, $hasHeads, $headIds) {
            $subproject->update(array_intersect_key($data, array_flip(['name', 'code', 'location', 'building_type_id', 'construction_type_id', 'is_active'])));
            if ($hasHeads) {
                $this->syncBudgetHeads($subproject->id, $headIds);
                foreach ($data['copy_budget_heads_to_subproject_ids'] ?? [] as $otherId) {
                    $other = Subproject::where('project_id', $subproject->project_id)->where('id', '!=', $subproject->id)->find($otherId);
                    if ($other) {
                        $this->syncBudgetHeadsWithoutDetaching($other->id, $headIds);
                    }
                }
            }
            $subproject->setAttribute(
                'budget_head_ids',
                $hasHeads ? $headIds : DB::table('subproject_budget_heads')->where('subproject_id', $subproject->id)->pluck('budget_head_id')->map(fn ($id) => (int) $id)->values()->all()
            );
            if (array_key_exists('member_ids', $data)) {
                $memberIds = $data['member_ids'] ?? [];
                $subproject->members()->sync($memberIds);
                foreach ($data['copy_to_subproject_ids'] ?? [] as $otherId) {
                    $other = Subproject::where('project_id', $subproject->project_id)->where('id', '!=', $subproject->id)->find($otherId);
                    if ($other) {
                        $other->members()->syncWithoutDetaching($memberIds);
                    }
                }
            }
            \App\Services\ActivityLogger::log('subproject.updated', "Tower {$subproject->name} updated", $subproject);
            return response()->json($subproject->load('members:id,name,email,user_type', 'project:id,name'));
        });
    }

    /** Deactivate / reactivate a tower (soft disable) — same contract as projects. */
    public function setActive(Request $request, Subproject $subproject)
    {
        $data = $request->validate(['is_active' => 'required|boolean']);
        $subproject->update(['is_active' => $data['is_active']]);
        \App\Services\ActivityLogger::log(
            'subproject.' . ($data['is_active'] ? 'activated' : 'deactivated'),
            "Tower {$subproject->name} " . ($data['is_active'] ? 'activated' : 'deactivated'),
            $subproject
        );
        return response()->json($subproject->load('members:id,name,email,user_type', 'project:id,name'));
    }

    public function destroy(Subproject $subproject)
    {
        $usage = ModuleHooks::run('subprojects.usage', ['subproject' => $subproject, 'usage' => []])['usage'] ?? [];

        if (array_sum($usage) > 0) {
            $parts = collect($usage)->filter()->map(fn ($n, $k) => "{$n} {$k}")->implode(', ');
            return response()->json([
                'message' => "This tower is in use ({$parts}) and cannot be deleted. Deactivate it instead.",
                'usage' => $usage,
            ], 422);
        }

        $subproject->delete();
        \App\Services\ActivityLogger::log('subproject.deleted', "Tower {$subproject->name} deleted", $subproject);
        return response()->json(['message' => 'Subproject deleted']);
    }

    private function syncBudgetHeads(int $subprojectId, array $headIds): void
    {
        DB::table('subproject_budget_heads')->where('subproject_id', $subprojectId)->delete();
        if (! $headIds) {
            return;
        }
        $now = now();
        $rows = array_map(fn ($id) => [
            'subproject_id' => $subprojectId,
            'budget_head_id' => $id,
            'created_at' => $now,
            'updated_at' => $now,
        ], $headIds);
        DB::table('subproject_budget_heads')->insert($rows);
    }

    private function syncBudgetHeadsWithoutDetaching(int $subprojectId, array $headIds): void
    {
        if (! $headIds) {
            return;
        }
        $existing = DB::table('subproject_budget_heads')
            ->where('subproject_id', $subprojectId)
            ->whereIn('budget_head_id', $headIds)
            ->pluck('budget_head_id')
            ->map(fn ($id) => (int) $id)
            ->all();
        $missing = array_values(array_diff($headIds, $existing));
        if (! $missing) {
            return;
        }
        $now = now();
        $rows = array_map(fn ($id) => [
            'subproject_id' => $subprojectId,
            'budget_head_id' => $id,
            'created_at' => $now,
            'updated_at' => $now,
        ], $missing);
        DB::table('subproject_budget_heads')->insert($rows);
    }

    private function assertHeadsMatchProjectOrBuildingType(?Project $project, ?int $buildingTypeId, array $headIds): void
    {
        if (empty($headIds)) {
            return;
        }
        if ($project && Schema::hasTable('project_budget_heads')) {
            $projectHeadIds = DB::table('project_budget_heads')
                ->where('project_id', $project->id)
                ->pluck('budget_head_id')
                ->map(fn ($id) => (int) $id)
                ->all();
            if (! empty($projectHeadIds)) {
                $invalidIds = array_values(array_diff($headIds, $projectHeadIds));
                if (! empty($invalidIds)) {
                    $invalidLabels = DB::table('master_options')->whereIn('id', $invalidIds)->pluck('label')->implode(', ');
                    throw ValidationException::withMessages([
                        'budget_head_ids' => "Only budget heads included on {$project->name} can be assigned. Invalid: {$invalidLabels}.",
                    ]);
                }

                return;
            }
        }
        if (! $buildingTypeId || ! Schema::hasTable('building_type_heads')) {
            return;
        }
        $mappedIds = DB::table('building_type_heads')
            ->where('building_type_id', $buildingTypeId)
            ->pluck('budget_head_id')
            ->map(fn ($id) => (int) $id)
            ->all();
        if (empty($mappedIds)) {
            return;
        }
        $invalidIds = array_values(array_diff($headIds, $mappedIds));
        if (empty($invalidIds)) {
            return;
        }
        $btLabel = DB::table('master_options')->where('id', $buildingTypeId)->value('label') ?: "building type #{$buildingTypeId}";
        $invalidLabels = DB::table('master_options')->whereIn('id', $invalidIds)->pluck('label')->implode(', ');
        throw ValidationException::withMessages([
            'budget_head_ids' => "Only budget heads mapped to {$btLabel} can be assigned. Invalid: {$invalidLabels}.",
        ]);
    }
}
