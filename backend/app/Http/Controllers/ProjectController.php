<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Project;
use App\Models\Subproject;
use App\Support\ModuleHooks;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

class ProjectController extends Controller
{
    public function index(Request $request)
    {
        $q = Project::with('client:id,name')->withCount(['subprojects', 'subprojects as active_subprojects_count' => fn ($w) => $w->where('is_active', true)])->orderBy('name')->orderBy('id');
        if ($request->filled('id')) {
            $q->whereKey($request->query('id'));
        }
        if ($request->filled('search')) {
            $s = $request->search;
            $q->where(fn ($w) => $w->where('name', 'like', "%{$s}%")->orWhere('short_code', 'like', "%{$s}%")->orWhere('location', 'like', "%{$s}%"));
        }
        if ($request->filled('active')) {
            $q->where('is_active', (bool) $request->active);
        }
        if ($this->shouldPaginate($request)) {
            $page = $this->paginateQuery($request, $q)->toArray();
            $items = collect($page['data']);
            $headMap = DB::table('project_budget_heads')
                ->whereIn('project_id', $items->pluck('id'))
                ->get(['project_id', 'budget_head_id'])
                ->groupBy('project_id');
            $page['data'] = $items->map(function ($item) use ($headMap) {
                $item['budget_head_ids'] = ($headMap[$item['id']] ?? collect())->pluck('budget_head_id')->map(fn ($id) => (int) $id)->values()->all();
                return $item;
            })->values()->all();
            return response()->json($page);
        }

        $projects = $q->get();
        $headMap = DB::table('project_budget_heads')
            ->whereIn('project_id', $projects->pluck('id'))
            ->get(['project_id', 'budget_head_id'])
            ->groupBy('project_id');
        foreach ($projects as $p) {
            $p->setAttribute('budget_head_ids', ($headMap[$p->id] ?? collect())->pluck('budget_head_id')->map(fn ($id) => (int) $id)->values()->all());
        }
        return response()->json($projects);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'short_code' => 'required|string|max:50|unique:projects,short_code',
            'location' => 'nullable|string|max:255',
            'location_id' => \App\Support\ModuleRegistry::enabled('settings') ? 'nullable|exists:master_options,id' : 'nullable|integer',
            'building_type_id' => \App\Support\ModuleRegistry::enabled('settings')
                ? ['required', Rule::exists('master_options', 'id')->where('type', 'building_type')]
                : 'required|integer',
            'construction_type_id' => \App\Support\ModuleRegistry::enabled('settings')
                ? ['required', Rule::exists('master_options', 'id')->where('type', 'construction_type')]
                : 'required|integer',
            'budget_head_ids' => 'required|array|min:1',
            'budget_head_ids.*' => \App\Support\ModuleRegistry::enabled('settings')
                ? ['integer', Rule::exists('master_options', 'id')->where('type', 'budget_head')]
                : 'integer',
            'client_id' => 'nullable|exists:clients,id',
            'description' => 'nullable|string',
        ]);
        $headIds = collect($data['budget_head_ids'] ?? [])->map(fn ($id) => (int) $id)->filter()->unique()->values()->all();
        $this->assertHeadsMatchBuildingType((int) $data['building_type_id'], $headIds);
        unset($data['budget_head_ids']);
        $project = DB::transaction(function () use ($data, $headIds) {
            $project = Project::create($data);
            $this->syncBudgetHeads($project->id, $headIds);
            return $project;
        });
        $project->setAttribute('budget_head_ids', $headIds);
        \App\Services\ActivityLogger::log('project.created', "Project {$project->name} ({$project->short_code}) created", $project);
        return response()->json($project, 201);
    }

    public function show(Project $project)
    {
        $project->load(['client', 'subprojects.members:id,name,email']);

        // Optional modules may attach extra relations to the payload (e.g. billing adds approvalFlows).
        \App\Support\ModuleHooks::run('projects.show', $project);

        return response()->json($project);
    }

    /**
     * GET /projects/{project}/details
     * Project details page: towers, members, budgets (heads), work orders,
     * purchase orders, bills (combined per WO/PO), vendors and charts.
     * Billing/PO figures are attached by their modules through the
     * `projects.details` hook so core never imports module classes.
     */
    public function details(Request $request, Project $project)
    {
        abort_if($request->user()->user_type === 'vendor', 403, 'Project details are not available to vendor accounts.');
        abort_unless($request->user()->hasPermission('projects', 'view'), 403, "You don't have permission to view project details.");

        $project->load([
            'client:id,name,gstin',
            'subprojects' => fn ($q) => $q->orderBy('name'),
            'subprojects.members:id,name,email,user_type',
        ]);
        $project->setAttribute(
            'budget_head_ids',
            DB::table('project_budget_heads')->where('project_id', $project->id)->pluck('budget_head_id')->map(fn ($id) => (int) $id)->values()->all()
        );

        $payload = [
            'project' => $project,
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

        $payload = ModuleHooks::run('projects.details', $payload, $payload);

        \App\Services\ActivityLogger::log('project.viewed', "Project details viewed: {$project->name}", $project);

        return response()->json($payload);
    }

    public function update(Request $request, Project $project)
    {
        $data = $request->validate([
            'name' => 'required|string|max:255',
            'short_code' => 'required|string|max:50|unique:projects,short_code,'.$project->id,
            'location' => 'nullable|string|max:255',
            'location_id' => \App\Support\ModuleRegistry::enabled('settings') ? 'nullable|exists:master_options,id' : 'nullable|integer',
            'building_type_id' => \App\Support\ModuleRegistry::enabled('settings')
                ? ['sometimes', 'required', Rule::exists('master_options', 'id')->where('type', 'building_type')]
                : 'sometimes|required|integer',
            'construction_type_id' => \App\Support\ModuleRegistry::enabled('settings')
                ? ['sometimes', 'required', Rule::exists('master_options', 'id')->where('type', 'construction_type')]
                : 'sometimes|required|integer',
            'budget_head_ids' => 'sometimes|required|array|min:1',
            'budget_head_ids.*' => \App\Support\ModuleRegistry::enabled('settings')
                ? ['integer', Rule::exists('master_options', 'id')->where('type', 'budget_head')]
                : 'integer',
            'client_id' => 'nullable|exists:clients,id',
            'description' => 'nullable|string',
            'status' => 'nullable|in:active,on_hold,closed',
            'is_active' => 'nullable|boolean',
        ]);
        $hasHeads = array_key_exists('budget_head_ids', $data);
        $headIds = collect($data['budget_head_ids'] ?? [])->map(fn ($id) => (int) $id)->filter()->unique()->values()->all();
        $effectiveBtId = isset($data['building_type_id']) ? (int) $data['building_type_id'] : ($project->building_type_id ? (int) $project->building_type_id : null);
        if ($hasHeads && $effectiveBtId) {
            $this->assertHeadsMatchBuildingType($effectiveBtId, $headIds);
        }
        unset($data['budget_head_ids']);
        DB::transaction(function () use ($project, $data, $hasHeads, $headIds) {
            $project->update($data);
            if ($hasHeads) {
                $this->syncBudgetHeads($project->id, $headIds);
            }
        });
        $project->setAttribute(
            'budget_head_ids',
            $hasHeads
                ? $headIds
                : DB::table('project_budget_heads')->where('project_id', $project->id)->pluck('budget_head_id')->map(fn ($id) => (int) $id)->values()->all()
        );
        \App\Services\ActivityLogger::log('project.updated', "Project {$project->name} updated", $project);
        return response()->json($project);
    }

    /** Deactivate / reactivate a project (soft disable). */
    public function setActive(Request $request, Project $project)
    {
        $data = $request->validate(['is_active' => 'required|boolean']);
        $project->update(['is_active' => $data['is_active']]);
        \App\Services\ActivityLogger::log(
            'project.' . ($data['is_active'] ? 'activated' : 'deactivated'),
            "Project {$project->name} " . ($data['is_active'] ? 'activated' : 'deactivated'),
            $project
        );
        return response()->json($project);
    }

    /**
     * Projects in use cannot be deleted — deactivate them instead.
     * Usage = towers (subprojects), budgets, work orders (checked via hooks so
     * core stays module-agnostic; when billing is off there are no WOs/POs).
     */
    public function destroy(Project $project)
    {
        $usage = ['subprojects' => $project->subprojects()->count()];
        $usage = ModuleHooks::run('projects.usage', ['project' => $project, 'usage' => $usage])['usage'] ?? $usage;
        $total = array_sum($usage);

        if ($total > 0) {
            $parts = collect($usage)->filter()->map(fn ($n, $k) => "{$n} {$k}")->implode(', ');
            return response()->json([
                'message' => "This project is in use ({$parts}) and cannot be deleted. Deactivate it instead.",
                'usage' => $usage,
            ], 422);
        }

        $project->delete();
        \App\Services\ActivityLogger::log('project.deleted', "Project {$project->name} deleted", $project);
        return response()->json(['message' => 'Project deleted']);
    }

    private function syncBudgetHeads(int $projectId, array $headIds): void
    {
        DB::table('project_budget_heads')->where('project_id', $projectId)->delete();
        if (! $headIds) {
            return;
        }
        $now = now();
        $rows = array_map(fn ($id) => [
            'project_id' => $projectId,
            'budget_head_id' => $id,
            'created_at' => $now,
            'updated_at' => $now,
        ], $headIds);
        DB::table('project_budget_heads')->insert($rows);
    }

    private function assertHeadsMatchBuildingType(?int $buildingTypeId, array $headIds): void
    {
        if (! $buildingTypeId || empty($headIds) || ! Schema::hasTable('building_type_heads')) {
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
