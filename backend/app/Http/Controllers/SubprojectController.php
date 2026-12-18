<?php

namespace App\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Subproject;
use App\Support\ModuleHooks;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;

class SubprojectController extends Controller
{
    public function index(Request $request)
    {
        $q = Subproject::with(['project:id,name,short_code', 'members:id,name,email,user_type'])
            ->orderBy('name')->orderBy('id');
        if ($request->filled('project_id')) {
            $q->where('project_id', $request->project_id);
        }
        if ($request->filled('search')) {
            $s = $request->search;
            $q->where('name', 'like', "%{$s}%");
        }
        if ($this->shouldPaginate($request)) {
            return response()->json($this->paginateQuery($request, $q));
        }

        return response()->json($q->get());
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

        $subproject->load(['project:id,name,short_code,location', 'members:id,name,email,user_type']);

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
            'member_ids' => 'nullable|array',
            'member_ids.*' => 'exists:users,id',
            'copy_to_subproject_ids' => 'nullable|array',
            'copy_to_subproject_ids.*' => 'exists:subprojects,id',
        ]);

        return DB::transaction(function () use ($data) {
            $sub = Subproject::create([
                'project_id' => $data['project_id'],
                'name' => $data['name'],
                'code' => $data['code'] ?? null,
                'location' => $data['location'] ?? null,
            ]);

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
            'member_ids' => 'nullable|array',
            'member_ids.*' => 'exists:users,id',
            'copy_to_subproject_ids' => 'nullable|array',
            'copy_to_subproject_ids.*' => 'exists:subprojects,id',
            'is_active' => 'nullable|boolean',
        ]);

        return DB::transaction(function () use ($data, $subproject) {
            $subproject->update(array_intersect_key($data, array_flip(['name', 'code', 'location', 'is_active'])));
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
}
