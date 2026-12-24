<?php

namespace App\Modules\Settings\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Models\Subproject;
use App\Modules\Settings\Models\MasterOption;
use App\Modules\Settings\Models\WbsCode;
use App\Services\ActivityLogger;
use App\Support\ModuleHooks;
use App\Support\WbsMatcher;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;

/**
 * Settings → Heads & WBS: the codes of one tower. A top-level code belongs to a
 * budget head (Earth Work → PL0001-Bldg-1) and is broken down below it to any
 * depth (PL0001-Bldg-1.1, PL0001-Bldg-1.1.1 …).
 *
 * Budgets, work orders and purchase orders keep their WBS codes as text and
 * offer this list as suggestions. A code they use can't be renamed or deleted.
 */
class WbsController extends Controller
{
    /** Levels separated by single dots (checked on the normalised code). */
    private const FORMAT = '/^[^.]+(\.[^.]+)*$/';

    /** GET /settings/wbs?subproject_id= → codes in tree order; "unlisted" counts codes in use that are missing here */
    public function index(Request $request)
    {
        $tower = $this->tower($request);
        $codes = $this->codes($tower);
        $usage = $this->usage($tower);
        $usedIn = $this->usedIn($usage);

        $rows = [];
        foreach ($codes as $key => $row) {
            $parent = collect(WbsMatcher::ancestors($key))->first(fn ($above) => $codes->has($above));
            $rows[$key] = [
                'id' => $row->id,
                'parent_id' => $parent === null ? null : $codes[$parent]->id,
                'depth' => $parent === null ? 0 : $rows[$parent]['depth'] + 1,
                'code' => $row->code,
                'budget_head_id' => $row->budget_head_id,
                'head' => $row->budgetHead?->label,
                'description' => $row->description,
                'tds_percent' => $row->tds_percent !== null ? (float) $row->tds_percent : null,
                'used_in' => $usedIn[$key] ?? [],
            ];
        }

        return response()->json([
            'codes' => array_values($rows),
            'unlisted' => count($this->unlisted($codes, $usage)),
        ]);
    }

    /** POST /settings/wbs { subproject_id, code, budget_head_id | description } */
    public function store(Request $request)
    {
        $tower = $this->tower($request);
        $row = WbsCode::create(['subproject_id' => $tower->id] + $this->validated($request, $this->codes($tower), $tower));
        ActivityLogger::log('wbs.created', "WBS {$row->code} added to {$tower->name}", $row);

        return response()->json($row, 201);
    }

    /** POST /settings/wbs/main — budget creators may add a main code, not child WBS codes. */
    public function storeMain(Request $request)
    {
        $tower = $this->tower($request);
        $data = $this->validated($request, $this->codes($tower), $tower);
        if (empty($data['budget_head_id'])) {
            throw ValidationException::withMessages([
                'code' => 'Budget creation can add only a main WBS code assigned to a budget head.',
            ]);
        }

        $row = WbsCode::create(['subproject_id' => $tower->id] + $data);
        ActivityLogger::log('wbs.created', "Main WBS {$row->code} added to {$tower->name}", $row);

        return response()->json($row, 201);
    }

    /** PUT /settings/wbs/{wbsCode} — a changed code is carried down to every code below it */
    public function update(Request $request, WbsCode $wbsCode)
    {
        $tower = $wbsCode->subproject;
        $codes = $this->codes($tower);
        $branch = $this->branch($wbsCode, $codes);
        $data = $this->validated($request, $codes->diffKeys($branch), $tower, $wbsCode->budget_head_id);

        $oldKey = WbsMatcher::norm($wbsCode->code);
        $newKey = WbsMatcher::norm($data['code']);
        if ($newKey !== $oldKey) {
            $this->assertUnused($wbsCode, $tower, 'renamed');
        }

        $levels = count(explode('.', $wbsCode->code));
        $renamed = $branch->map(fn ($row) => implode('.', [$data['code'], ...array_slice(explode('.', $row->code), $levels)]));
        if ($renamed->max(fn ($code) => mb_strlen($code)) > 100) {
            throw ValidationException::withMessages(['code' => 'A code below this one would become longer than 100 characters.']);
        }

        DB::transaction(function () use ($wbsCode, $data, $branch, $renamed, $oldKey, $newKey) {
            // Longest first when codes grow, shortest first when they shrink, so two rows never hold the same code half-way.
            foreach ($branch->sortBy(fn ($row, $key) => strlen($key), SORT_NUMERIC, strlen($newKey) > strlen($oldKey)) as $key => $row) {
                $row->update(['code' => $renamed[$key]]);
            }
            $wbsCode->update($data);
        });
        ActivityLogger::log('wbs.updated', "WBS {$wbsCode->code} updated in {$tower->name}", $wbsCode);

        return response()->json($wbsCode);
    }

    /** DELETE /settings/wbs/{wbsCode} — also deletes every code below it */
    public function destroy(WbsCode $wbsCode)
    {
        $tower = $wbsCode->subproject;
        $this->assertUnused($wbsCode, $tower, 'deleted');

        $branch = $this->branch($wbsCode, $this->codes($tower));
        WbsCode::whereKey($branch->pluck('id'))->delete();
        ActivityLogger::log('wbs.deleted', "WBS {$branch->pluck('code')->implode(', ')} deleted from {$tower->name}", $wbsCode);

        return response()->json(['message' => 'Deleted']);
    }

    /** POST /settings/wbs/add-used { subproject_id } — lists every code in use that is missing here, with its head or description */
    public function addUsed(Request $request)
    {
        $tower = $this->tower($request);
        $new = $this->unlisted($this->codes($tower), $this->usage($tower));

        DB::transaction(function () use ($tower, $new) {
            foreach ($new as $row) {
                WbsCode::create([
                    'subproject_id' => $tower->id,
                    'code' => $row['code'],
                    'budget_head_id' => isset($row['head']) ? $this->headId($row['head']) : null,
                    'description' => $row['description'] ?? null,
                ]);
            }
        });
        ActivityLogger::log('wbs.created', count($new)." WBS codes in use added to {$tower->name}", $tower);

        return response()->json(['added' => count($new)]);
    }

    /** PUT /settings/wbs/budget-heads { subproject_id, budget_head_ids[], building_type_id? } — assign budget heads to a tower from Heads & WBS */
    public function syncBudgetHeads(Request $request)
    {
        $data = $request->validate([
            'subproject_id' => 'required|exists:subprojects,id',
            'budget_head_ids' => 'required|array|min:1',
            'budget_head_ids.*' => ['integer', Rule::exists('master_options', 'id')->where('type', 'budget_head')],
            'building_type_id' => ['nullable', Rule::exists('master_options', 'id')->where('type', 'building_type')],
        ]);

        $tower = Subproject::with('project:id,name,building_type_id')->findOrFail($data['subproject_id']);
        $headIds = collect($data['budget_head_ids'])->map(fn ($id) => (int) $id)->unique()->values()->all();

        $existingProjectBtId = $tower->project?->building_type_id ? (int) $tower->project->building_type_id : null;
        $existingTowerBtId = $tower->building_type_id ? (int) $tower->building_type_id : null;
        $requestedBtId = isset($data['building_type_id']) && $data['building_type_id'] ? (int) $data['building_type_id'] : null;

        $effectiveBtId = $existingProjectBtId ?: $existingTowerBtId ?: $requestedBtId;
        if ($effectiveBtId && Schema::hasTable('building_type_heads')) {
            $mappedIds = DB::table('building_type_heads')
                ->where('building_type_id', $effectiveBtId)
                ->pluck('budget_head_id')
                ->map(fn ($id) => (int) $id)
                ->all();
            if (! empty($mappedIds)) {
                $invalidIds = array_values(array_diff($headIds, $mappedIds));
                if (! empty($invalidIds)) {
                    $btLabel = DB::table('master_options')->where('id', $effectiveBtId)->value('label') ?: "building type #{$effectiveBtId}";
                    $invalidLabels = DB::table('master_options')->whereIn('id', $invalidIds)->pluck('label')->implode(', ');
                    throw ValidationException::withMessages([
                        'budget_head_ids' => "Only budget heads mapped to {$btLabel} can be assigned. Not mapped: {$invalidLabels}. Update Building Type Heads first if needed.",
                    ]);
                }
            }
        }

        DB::transaction(function () use ($tower, $headIds, $effectiveBtId, $existingProjectBtId, $existingTowerBtId) {
            if ($effectiveBtId && ! $existingProjectBtId && $tower->project) {
                $tower->project->update(['building_type_id' => $effectiveBtId]);
            }
            if ($effectiveBtId && ! $existingTowerBtId) {
                $tower->update(['building_type_id' => $effectiveBtId]);
            }

            DB::table('subproject_budget_heads')->where('subproject_id', $tower->id)->delete();
            $now = now();
            $rows = array_map(fn ($id) => [
                'subproject_id' => $tower->id,
                'budget_head_id' => $id,
                'created_at' => $now,
                'updated_at' => $now,
            ], $headIds);
            DB::table('subproject_budget_heads')->insert($rows);
        });

        ActivityLogger::log('subproject.updated', count($headIds)." budget head(s) assigned to {$tower->name}", $tower);

        return response()->json([
            'subproject_id' => (int) $tower->id,
            'building_type_id' => $effectiveBtId,
            'budget_head_ids' => $headIds,
        ]);
    }

    private function tower(Request $request): Subproject
    {
        $data = $request->validate(['subproject_id' => 'nullable|exists:subprojects,id']);

        return Subproject::findOrFail($data['subproject_id']);
    }

    /** @return Collection<string, WbsCode> the tower's codes in tree order, keyed by normalised code */
    private function codes(Subproject $tower): Collection
    {
        return WbsCode::with('budgetHead:id,label')->where('subproject_id', $tower->id)->get()
            ->sort(fn ($a, $b) => WbsMatcher::compare($a->code, $b->code))
            ->keyBy(fn ($row) => WbsMatcher::norm($row->code));
    }

    /** The code itself and every code below it. */
    private function branch(WbsCode $top, Collection $codes): Collection
    {
        $topKey = WbsMatcher::norm($top->code);

        return $codes->filter(fn ($row, $key) => (string) $key === $topKey || str_starts_with($key, $topKey.'.'));
    }

    /**
     * A new or changed code must be free in the tower. Below an existing code it
     * needs a description; anywhere else it is top-level and needs a budget head
     * that is assigned to the tower (or its project).
     */
    private function validated(Request $request, Collection $others, Subproject $tower, ?int $existingHeadId = null): array
    {
        $data = $request->validate([
            'code' => 'required|string|max:100',
            'budget_head_id' => ['nullable', Rule::exists('master_options', 'id')->where('type', 'budget_head')],
            'description' => 'nullable|string',
            'tds_percent' => 'nullable|numeric|min:0|max:100',
        ]);
        $code = $data['code'];

        if (! preg_match(self::FORMAT, WbsMatcher::norm($code))) {
            throw ValidationException::withMessages(['code' => 'Separate the levels of a WBS code with single dots, e.g. PL0001-Bldg-1.1.2.']);
        }
        if ($others->has(WbsMatcher::norm($code))) {
            throw ValidationException::withMessages(['code' => "{$code} already exists for this tower."]);
        }
        $above = collect(WbsMatcher::ancestors($code))->first(fn ($key) => $others->has($key));
        if ($above !== null) {
            if (empty($data['description'])) {
                throw ValidationException::withMessages(['description' => "{$code} falls under {$others[$above]->code}. Add it there as a sub-code with a description."]);
            }

            return ['code' => $code, 'budget_head_id' => null, 'description' => $data['description'], 'tds_percent' => array_key_exists('tds_percent', $data) ? $data['tds_percent'] : null];
        }
        if (empty($data['budget_head_id'])) {
            throw ValidationException::withMessages(['budget_head_id' => "Choose the budget head for {$code}."]);
        }

        if ($existingHeadId === null || (int) $data['budget_head_id'] !== (int) $existingHeadId) {
            $allowedHeadIds = $this->allowedHeadIds($tower);
            if (empty($allowedHeadIds)) {
                throw ValidationException::withMessages([
                    'budget_head_id' => "No budget heads are assigned to {$tower->name} yet. Assign at least one budget head under Projects & Towers first.",
                ]);
            }
            if (! in_array((int) $data['budget_head_id'], $allowedHeadIds, true)) {
                throw ValidationException::withMessages([
                    'budget_head_id' => "This budget head is not assigned to {$tower->name}. Assign it under Projects & Towers first.",
                ]);
            }

            $existingSameHead = $others->first(
                fn ($row) => $row->budget_head_id !== null
                    && (int) $row->budget_head_id === (int) $data['budget_head_id']
                    && ! collect(WbsMatcher::ancestors($row->code))->first(fn ($key) => $others->has($key))
            );
            if ($existingSameHead) {
                $headLabel = $existingSameHead->budgetHead?->label ?: 'This budget head';
                throw ValidationException::withMessages([
                    'budget_head_id' => "{$headLabel} already has a top-level WBS code ({$existingSameHead->code}) for {$tower->name}. Add sub-codes under {$existingSameHead->code} using + instead.",
                ]);
            }
        }

        $description = isset($data['description']) && trim((string) $data['description']) !== ''
            ? trim((string) $data['description'])
            : null;

        return [
            'code' => $code,
            'budget_head_id' => $data['budget_head_id'],
            'description' => $description,
            'tds_percent' => array_key_exists('tds_percent', $data) ? $data['tds_percent'] : null,
        ];
    }

    /** Budget heads assigned to the tower (falling back to project-level heads if none are set on the tower). */
    private function allowedHeadIds(Subproject $tower): array
    {
        if (Schema::hasTable('subproject_budget_heads')) {
            $ids = DB::table('subproject_budget_heads')
                ->where('subproject_id', $tower->id)
                ->pluck('budget_head_id')
                ->map(fn ($id) => (int) $id)
                ->unique()
                ->values()
                ->all();
            if (! empty($ids)) {
                return $ids;
            }
        }
        if (Schema::hasTable('project_budget_heads')) {
            return DB::table('project_budget_heads')
                ->where('project_id', $tower->project_id)
                ->pluck('budget_head_id')
                ->map(fn ($id) => (int) $id)
                ->unique()
                ->values()
                ->all();
        }

        return [];
    }

    /** Lines of the tower that carry a WBS code, per source: Budget → [[wbs_code, budget_head, description], …] */
    private function usage(Subproject $tower): array
    {
        $scope = ['project_id' => $tower->project_id, 'subproject_id' => $tower->id, 'usage' => []];

        return ModuleHooks::run('settings.wbs_usage', $scope, $scope)['usage'];
    }

    /** Normalised code → the sources that use it or a code below it. */
    private function usedIn(array $usage): array
    {
        $usedIn = [];
        foreach ($usage as $source => $lines) {
            foreach ($lines as $line) {
                foreach ([WbsMatcher::norm($line['wbs_code']), ...WbsMatcher::ancestors($line['wbs_code'])] as $key) {
                    $usedIn[$key][$source] = $source;
                }
            }
        }

        return array_map('array_values', $usedIn);
    }

    private function assertUnused(WbsCode $row, Subproject $tower, string $action): void
    {
        $sources = $this->usedIn($this->usage($tower))[WbsMatcher::norm($row->code)] ?? [];
        if ($sources) {
            throw ValidationException::withMessages([
                'code' => "{$row->code} or a code below it is in use (".implode(', ', $sources)."), so it can't be {$action}.",
            ]);
        }
    }

    /**
     * Codes in use that are missing here, parents first. Budget lines name a
     * head, so they can become top-level codes; work order and purchase order
     * codes are only taken when they fall under a listed code.
     */
    private function unlisted(Collection $codes, array $usage): array
    {
        $listed = $codes->map(fn () => true)->toBase();
        $new = [];
        foreach (collect($usage)->flatten(1)->sort(fn ($a, $b) => WbsMatcher::compare($a['wbs_code'], $b['wbs_code'])) as $line) {
            $key = WbsMatcher::norm($line['wbs_code']);
            $head = trim((string) ($line['budget_head'] ?? ''));
            $row = $listed->hasAny(WbsMatcher::ancestors($key))
                ? ['description' => trim((string) ($line['description'] ?? '')) ?: $head]
                : ['head' => $head];
            if ($listed->has($key) || ! preg_match(self::FORMAT, $key) || strlen($key) > 100 || current($row) === '') {
                continue;
            }
            $listed->put($key, true);
            $new[] = ['code' => trim($line['wbs_code'])] + $row;
        }

        return $new;
    }

    /** Finds a budget head by name, ignoring capitals, or creates it. */
    private function headId(string $label): int
    {
        $heads = MasterOption::where('type', 'budget_head')->get();
        $head = $heads->first(fn ($head) => mb_strtolower($head->label) === mb_strtolower($label))
            ?? MasterOption::create([
                'type' => 'budget_head', 'label' => $label, 'is_active' => true,
                'sort_order' => (int) $heads->max('sort_order') + 1,
            ]);

        return $head->id;
    }
}
