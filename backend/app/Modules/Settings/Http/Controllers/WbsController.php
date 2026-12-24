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
        $row = WbsCode::create(['subproject_id' => $tower->id] + $this->validated($request, $this->codes($tower)));
        ActivityLogger::log('wbs.created', "WBS {$row->code} added to {$tower->name}", $row);

        return response()->json($row, 201);
    }

    /** PUT /settings/wbs/{wbsCode} — a changed code is carried down to every code below it */
    public function update(Request $request, WbsCode $wbsCode)
    {
        $tower = $wbsCode->subproject;
        $codes = $this->codes($tower);
        $branch = $this->branch($wbsCode, $codes);
        $data = $this->validated($request, $codes->diffKeys($branch));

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
     * needs a description; anywhere else it is top-level and needs a budget head.
     */
    private function validated(Request $request, Collection $others): array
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

        return ['code' => $code, 'budget_head_id' => $data['budget_head_id'], 'description' => null, 'tds_percent' => array_key_exists('tds_percent', $data) ? $data['tds_percent'] : null];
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
