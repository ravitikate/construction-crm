<?php

namespace App\Modules\Billing\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Billing\Models\Budget;
use App\Modules\Billing\Models\BudgetItem;
use App\Models\Project;
use App\Models\Subproject;
use App\Support\WbsMatcher;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use App\Modules\Settings\Models\WbsCode;
use Illuminate\Validation\ValidationException;
use App\Modules\Billing\Imports\RowsImport;
use Maatwebsite\Excel\Facades\Excel;
use App\Modules\Billing\Models\Payment;
use App\Modules\Billing\Models\WorkOrder;
use App\Modules\Billing\Models\WorkOrderItem;
use App\Services\ActivityLogger;

class BudgetController extends Controller
{
    public function index(Request $request)
    {
        $q = Budget::with(['project:id,name,short_code', 'subproject:id,name', 'creator:id,name'])
            ->whereHas('project')
            ->withCount('items')
            ->orderByDesc('id');

        if ($request->filled('project_id')) $q->where('project_id', $request->project_id);
        if ($request->filled('subproject_id')) $q->where('subproject_id', $request->subproject_id);
        if ($request->filled('search')) {
            $s = $request->search;
            $q->where(fn ($w) => $w->where('title', 'like', "%{$s}%")
                ->orWhereHas('project', fn ($project) => $project->where('name', 'like', "%{$s}%")));
        }

        $isPaginated = $this->shouldPaginate($request);
        $page = $isPaginated ? $this->paginateQuery($request, $q) : null;
        $budgets = $isPaginated ? $page->getCollection() : $q->get();

        if ($isPaginated && $budgets->isNotEmpty()) {
            $pairs = $budgets->map(fn ($budget) => [$budget->project_id, $budget->subproject_id])->unique();
            $matchingPairs = function ($query) use ($pairs) {
                $query->where(function ($where) use ($pairs) {
                    foreach ($pairs as [$projectId, $subprojectId]) {
                        $where->orWhere(function ($pair) use ($projectId, $subprojectId) {
                            $pair->where('project_id', $projectId);
                            $subprojectId === null
                                ? $pair->whereNull('subproject_id')
                                : $pair->where('subproject_id', $subprojectId);
                        });
                    }
                });
            };

            $committed = WorkOrder::query()
                ->select('project_id', 'subproject_id')
                ->selectRaw('SUM(total_amount) as amount')
                ->where('status', 'validated')
                ->where($matchingPairs)
                ->groupBy('project_id', 'subproject_id')
                ->get()
                ->keyBy(fn ($row) => $row->project_id.':'.($row->subproject_id ?? 'null'));

            $paid = Payment::query()
                ->join('abstract_bills', 'payments.abstract_bill_id', '=', 'abstract_bills.id')
                ->join('work_orders', 'abstract_bills.work_order_id', '=', 'work_orders.id')
                ->select('work_orders.project_id', 'work_orders.subproject_id')
                ->selectRaw('SUM(payments.amount) as amount')
                ->where($matchingPairs)
                ->groupBy('work_orders.project_id', 'work_orders.subproject_id')
                ->get()
                ->keyBy(fn ($row) => $row->project_id.':'.($row->subproject_id ?? 'null'));

            $budgets->each(function ($budget) use ($committed, $paid) {
                $key = $budget->project_id.':'.($budget->subproject_id ?? 'null');
                $budget->committed_amount = (float) ($committed[$key]->amount ?? 0);
                $budget->paid_amount = (float) ($paid[$key]->amount ?? 0);
            });
        } else {
            // Legacy unpaginated callers retain their existing response shape.
            $budgets->each(function ($budget) {
                $budget->committed_amount = (float) WorkOrder::where('project_id', $budget->project_id)
                    ->where('subproject_id', $budget->subproject_id)->where('status', 'validated')->sum('total_amount');
                $budget->paid_amount = (float) Payment::whereHas('abstract.workOrder', fn ($workOrder) => $workOrder
                    ->where('project_id', $budget->project_id)->where('subproject_id', $budget->subproject_id))->sum('amount');
            });
        }

        if ($isPaginated) {
            $page->setCollection($budgets);

            return response()->json($page);
        }

        return response()->json($budgets);
    }

    public function show(Budget $budget)
    {
        $budget->load(['project:id,name,short_code', 'subproject:id,name', 'items', 'creator:id,name']);
        $budget->committed_amount = (float) \App\Modules\Billing\Models\WorkOrder::where('project_id', $budget->project_id)
            ->where('subproject_id', $budget->subproject_id)->where('status', 'validated')->sum('total_amount');
        $budget->paid_amount = (float) \App\Modules\Billing\Models\Payment::whereHas('abstract.workOrder', fn ($w) => $w
            ->where('project_id', $budget->project_id)->where('subproject_id', $budget->subproject_id))->sum('amount');
        return response()->json($budget);
    }

    /**
     * Manual creation: { project_id, subproject_id, title, notes?, items: [{budget_head, wbs_code, amount, type}] }
     */
    public function store(Request $request)
    {
        $data = $request->validate([
            'project_id' => 'required|exists:projects,id',
            'subproject_id' => 'required|exists:subprojects,id',
            'title' => 'required|string|max:255',
            'notes' => 'nullable|string',
            'items' => 'required|array|min:1',
            'items.*.budget_head' => 'nullable|string|max:255',
            'items.*.wbs_code' => 'nullable|string|max:100',
            'items.*.amount' => 'nullable|numeric|min:0',
            'items.*.type' => 'nullable|string|max:50',
        ]);

        $this->assertNoDuplicateHeads($data['items']);
        $this->assertMainWbsCodes((int) $data['subproject_id'], $data['items']);

        return DB::transaction(function () use ($data, $request) {
            $tower = Subproject::query()->whereKey($data['subproject_id'])->lockForUpdate()->firstOrFail();
            $this->assertCanCreateRevision($tower);

            $budget = Budget::create([
                'project_id' => $data['project_id'],
                'subproject_id' => $tower->id,
                'title' => $data['title'],
                'notes' => $data['notes'] ?? null,
                'status' => 'draft',
                'created_by' => $request->user()->id,
            ]);

            $total = 0.0;
            foreach (array_values($data['items']) as $i => $it) {
                $amount = $this->lineAmount($it);
                $total += $amount;
                BudgetItem::create([
                    'budget_id' => $budget->id, 'sr_no' => $i + 1,
                    'budget_head' => $it['budget_head'] ?? null, 'wbs_code' => $it['wbs_code'] ?? null,
                    'amount' => $amount, 'type' => $it['type'] ?? null,
                ]);
            }
            $budget->update(['total_amount' => round($total, 2)]);
            ActivityLogger::log('budget.created', "Budget {$budget->title} created", $budget);

            return response()->json($budget->load(['items', 'project:id,name', 'subproject:id,name']), 201);
        });
    }

    /**
     * POST /budgets/parse (multipart file) → preview parsed rows WITHOUT saving.
     * Lets the create/edit form load an Excel sheet into the editable table.
     */
    public function parse(Request $request)
    {
        $request->validate([
            'file' => 'required|file|mimes:xlsx,xls,csv,txt|max:10240',
            'subproject_id' => 'nullable|exists:subprojects,id',
        ]);

        try {
            [$items, $error] = $this->parseRows($request->file('file'));
        } catch (\Throwable $e) {
            return response()->json(['message' => 'Could not read the file: '.$e->getMessage()], 422);
        }
        if ($error) {
            return response()->json(['message' => $error], 422);
        }
        if (count($items) === 0) {
            return response()->json(['message' => 'No data rows found in the file.'], 422);
        }
        if ($request->filled('subproject_id')) {
            $this->assertMainWbsCodes((int) $request->subproject_id, $items);
        }

        return response()->json(['items' => $items, 'count' => count($items)]);
    }

    /**
     * Parse an uploaded sheet into normalised budget rows.
     * Returns [items, errorMessage].
     */
    private function parseRows($file): array
    {
        $rows = Excel::toArray(new RowsImport, $file)[0] ?? [];
        if (count($rows) < 2) {
            return [[], 'The file appears to be empty.'];
        }

        $header = array_map(fn ($h) => strtolower(trim((string) $h)), array_shift($rows));
        $col = function (array $names) use ($header) {
            foreach ($header as $i => $h) {
                foreach ($names as $n) {
                    if ($h === $n || str_contains($h, $n)) return $i;
                }
            }
            return null;
        };

        $iWbs = $col(['wbs']); $iHead = $col(['budget head', 'budget_head', 'head']);
        $iAmount = $col(['amount']); $iType = $col(['type']);

        if ($iHead === null && $iWbs === null) {
            return [[], 'Header row not recognised. Expected columns: Budget Head, WBS, Amount, Type.'];
        }

        $items = [];
        foreach ($rows as $r) {
            $head = trim((string) ($iHead !== null ? ($r[$iHead] ?? '') : ''));
            $wbs = trim((string) ($iWbs !== null ? ($r[$iWbs] ?? '') : ''));
            if ($head === '' && $wbs === '') continue; // skip blank rows

            $amount = $iAmount !== null ? $this->num($r[$iAmount] ?? 0) : 0;

            $items[] = [
                'budget_head' => $head ?: null,
                'wbs_code' => $wbs ?: null,
                'amount' => round($amount, 2),
                'type' => $iType !== null ? (trim((string) ($r[$iType] ?? '')) ?: null) : null,
            ];
        }

        return [$items, null];
    }

    /**
     * Excel upload (multipart/form-data):
     *   file: xlsx/csv with columns Budget Head | WBS | Amount | Type
     *   project_id, subproject_id, title
     * First row is treated as the header row.
     */
    public function import(Request $request)
    {
        $data = $request->validate([
            'project_id' => 'required|exists:projects,id',
            'subproject_id' => 'required|exists:subprojects,id',
            'title' => 'required|string|max:255',
            'file' => 'required|file|mimes:xlsx,xls,csv,txt|max:10240',
        ]);

        [$items, $error] = $this->parseRows($request->file('file'));
        if ($error) {
            return response()->json(['message' => $error], 422);
        }
        if (count($items) === 0) {
            return response()->json(['message' => 'No data rows found in the file.'], 422);
        }
        $this->assertMainWbsCodes((int) $data['subproject_id'], $items);

        return DB::transaction(function () use ($data, $items, $request) {
            $tower = Subproject::query()->whereKey($data['subproject_id'])->lockForUpdate()->firstOrFail();
            $this->assertCanCreateRevision($tower);
            $budget = Budget::create([
                'project_id' => $data['project_id'], 'subproject_id' => $tower->id,
                'title' => $data['title'], 'status' => 'draft', 'created_by' => $request->user()->id,
            ]);
            $total = $this->writeItems($budget, $items);
            $budget->update(['total_amount' => $total]);
            ActivityLogger::log('budget.imported', "Budget {$budget->title} imported from Excel ({$total})", $budget);

            return response()->json($budget->load(['items', 'project:id,name', 'subproject:id,name']), 201);
        });
    }

    /** Replace the lines of an existing budget (used by both manual rows and Excel-edit). */
    private function writeItems(Budget $budget, array $items): float
    {
        $total = 0.0;
        foreach (array_values($items) as $i => $it) {
            $amount = $this->lineAmount($it);
            $total += $amount;
            BudgetItem::create([
                'budget_id' => $budget->id, 'sr_no' => $i + 1,
                'budget_head' => $it['budget_head'] ?? null, 'wbs_code' => $it['wbs_code'] ?? null,
                'amount' => $amount, 'type' => $it['type'] ?? null,
            ]);
        }
        return round($total, 2);
    }

    /** Activate a revision or return to the previously active version. */
    public function setStatus(Request $request, Budget $budget)
    {
        $data = $request->validate(['status' => 'required|in:draft,validated']);

        $budget = DB::transaction(function () use ($data, $budget) {
            Subproject::query()->whereKey($budget->subproject_id)->lockForUpdate()->firstOrFail();
            $budget = Budget::query()->whereKey($budget->id)->lockForUpdate()->firstOrFail();

            if ($budget->status === 'superseded') {
                throw ValidationException::withMessages([
                    'status' => 'This budget is historical and cannot be changed. Create a new revision to make changes.',
                ]);
            }

            if ($data['status'] === 'validated') {
                if ($budget->status !== 'validated') {
                    $items = $budget->items()->get(['wbs_code'])->map(fn ($item) => ['wbs_code' => $item->wbs_code])->all();
                    $error = $this->validateBudgetEdit($budget, $items);
                    if ($error) {
                        throw ValidationException::withMessages(['items' => $error]);
                    }

                    $previousBudgets = Budget::query()
                        ->where('subproject_id', $budget->subproject_id)
                        ->where('status', 'validated')
                        ->whereKeyNot($budget->id)
                        ->lockForUpdate()
                        ->get();
                    foreach ($previousBudgets as $previous) {
                        $previous->update(['status' => 'superseded']);
                        ActivityLogger::log('budget.superseded', "Budget {$previous->title} superseded by {$budget->title}", $previous);
                    }

                    $budget->update(['status' => 'validated']);
                    ActivityLogger::log('budget.validated', "Budget {$budget->title} validated and activated", $budget);
                }
            } elseif ($budget->status === 'validated') {
                $budget->update(['status' => 'draft']);
                ActivityLogger::log('budget.unvalidated', "Budget {$budget->title} moved to draft", $budget);

                $previous = Budget::query()
                    ->where('subproject_id', $budget->subproject_id)
                    ->where('status', 'superseded')
                    ->where('id', '<', $budget->id)
                    ->orderByDesc('id')
                    ->lockForUpdate()
                    ->first();
                if ($previous) {
                    $previous->update(['status' => 'validated']);
                    ActivityLogger::log('budget.reactivated', "Previous budget {$previous->title} reactivated", $previous);
                }
            }

            return $budget->fresh();
        });

        return response()->json($budget);
    }

    public function update(Request $request, Budget $budget)
    {
        if ($budget->status !== 'draft') {
            throw ValidationException::withMessages([
                'budget' => 'Only draft budgets can be edited. Create a new revision for a validated budget.',
            ]);
        }

        $data = $request->validate([
            'title' => 'required|string|max:255',
            'notes' => 'nullable|string',
            'items' => 'nullable|array',
            'items.*.budget_head' => 'nullable|string|max:255',
            'items.*.wbs_code' => 'nullable|string|max:100',
            'items.*.amount' => 'nullable|numeric|min:0',
            'items.*.type' => 'nullable|string|max:50',
        ]);

        // Re-validate the OLD budget before applying an edit: WBS codes that are
        // already referenced by a work order / purchase order cannot be removed
        // or renamed (the WOs would no longer match any budget head).
        if (isset($data['items'])) {
            $this->assertNoDuplicateHeads($data['items']);
            $this->assertMainWbsCodes((int) $budget->subproject_id, $data['items']);
            $err = $this->validateBudgetEdit($budget, $data['items']);
            if ($err) {
                return response()->json(['message' => $err], 422);
            }
        }

        return DB::transaction(function () use ($data, $budget) {
            $budget->update(['title' => $data['title'], 'notes' => $data['notes'] ?? null]);
            if (isset($data['items'])) {
                $budget->items()->delete();
                $total = 0.0;
                foreach (array_values($data['items']) as $i => $it) {
                    $amount = $this->lineAmount($it);
                    $total += $amount;
                    BudgetItem::create([
                        'budget_id' => $budget->id, 'sr_no' => $i + 1,
                        'budget_head' => $it['budget_head'] ?? null, 'wbs_code' => $it['wbs_code'] ?? null,
                        'amount' => $amount, 'type' => $it['type'] ?? null,
                    ]);
                }
                $budget->update(['total_amount' => round($total, 2)]);
            }
            ActivityLogger::log('budget.updated', "Budget {$budget->title} updated", $budget);
            return response()->json($budget->load('items'));
        });
    }

    /**
     * Guard for editing a budget that WOs/POs already reference: any WBS code
     * in use by a WO/PO item on this project+tower must still exist in the new
     * item list (as the same code or a prefix of the used code).
     */
    private function validateBudgetEdit(Budget $budget, array $newItems): ?string
    {
        $usedCodes = $this->usedWbsCodes($budget->project_id, $budget->subproject_id);
        if (count($usedCodes) === 0) {
            return null;
        }
        $newCodes = collect($newItems)->pluck('wbs_code')->filter()->map(fn ($c) => WbsMatcher::norm($c))->values()->all();

        $missing = [];
        foreach ($usedCodes as $used) {
            $ok = false;
            foreach ($newCodes as $nc) {
                if ($used === $nc || str_starts_with($used, $nc.'.')) { $ok = true; break; }
            }
            if (! $ok) $missing[] = $used;
        }
        if (count($missing) > 0) {
            $sample = implode(', ', array_slice($missing, 0, 5));
            return "These WBS codes are already used by work orders / purchase orders and can't be removed from the budget: {$sample}.". (count($missing) > 5 ? ' …' : '');
        }
        return null;
    }

    /** WBS codes on WO + PO items that sit under any budget head code on this project+tower. */
    private function usedWbsCodes(int $projectId, int $subprojectId): array
    {
        $woCodes = WorkOrderItem::query()
            ->whereHas('workOrder', fn ($q) => $q->where('project_id', $projectId)->where('subproject_id', $subprojectId))
            ->whereNotNull('wbs_code')->pluck('wbs_code')->all();

        $codes = array_values(array_unique(array_filter(array_map(fn ($c) => WbsMatcher::norm($c), $woCodes))));

        // Purchase order items come in through the hook (billing must not import the PO module)
        $po = \App\Support\ModuleHooks::run('billing.used_wbs', ['project_id' => $projectId, 'subproject_id' => $subprojectId, 'codes' => []], []);
        $codes = array_values(array_unique(array_merge($codes, array_map(fn ($c) => WbsMatcher::norm($c), $po['codes'] ?? []))));

        // Only codes that hang under a CURRENT budget head (any budget of this project+tower) matter
        $budgetCodes = BudgetItem::query()
            ->whereHas('budget', fn ($q) => $q->where('project_id', $projectId)->where('subproject_id', $subprojectId)->where('status', 'validated'))
            ->whereNotNull('wbs_code')->pluck('wbs_code')->map(fn ($c) => WbsMatcher::norm($c))->filter()->all();
        return array_values(array_filter($codes, function ($c) use ($budgetCodes) {
            foreach ($budgetCodes as $b) {
                if ($c === $b || str_starts_with($c, $b.'.')) return true;
            }
            return false;
        }));
    }

    /** A budget in use (its WBS heads referenced by a WO/PO) cannot be deleted. */
    public function destroy(Budget $budget)
    {
        if ($budget->status !== 'draft') {
            return response()->json(['message' => 'Only draft budgets can be deleted. Validated and historical budgets are retained for audit.'], 422);
        }

        $used = $this->usedWbsCodes($budget->project_id, $budget->subproject_id);
        if (count($used) > 0) {
            return response()->json([
                'message' => 'This budget is in use by work orders / purchase orders ('.count($used).' WBS code(s)) and cannot be deleted.',
            ], 422);
        }
        $budget->delete();
        ActivityLogger::log('budget.deleted', "Budget {$budget->title} deleted", $budget);
        return response()->json(['message' => 'Budget deleted']);
    }

    private function lineAmount(array $it): float
    {
        return round((float) ($it['amount'] ?? 0), 2);
    }

    private function num($v): float
    {
        if (is_numeric($v)) return (float) $v;
        // handles Indian formatted "28,08,329.00"
        $clean = preg_replace('/[^0-9.\-]/', '', str_replace(',', '', (string) $v));
        return is_numeric($clean) ? (float) $clean : 0.0;
    }

    private function assertNoDuplicateHeads(array $items): void
    {
        $seen = [];
        foreach ($items as $i => $it) {
            $head = trim((string) ($it['budget_head'] ?? ''));
            if ($head === '') {
                continue;
            }
            $key = mb_strtolower($head);
            if (isset($seen[$key])) {
                throw \Illuminate\Validation\ValidationException::withMessages([
                    'items' => "Budget head \"{$head}\" is repeated (rows ".($seen[$key] + 1).' and '.($i + 1).'). Each budget head can only appear once.',
                ]);
            }
            $seen[$key] = $i;
        }
    }

    private function assertCanCreateRevision(Subproject $tower): void
    {
        $draft = Budget::where('subproject_id', $tower->id)->where('status', 'draft')->latest('id')->first();
        if ($draft) {
            throw ValidationException::withMessages([
                'subproject_id' => "Draft budget \"{$draft->title}\" already exists for {$tower->name}. Validate it before creating another revision.",
            ]);
        }

        $latest = Budget::where('subproject_id', $tower->id)->latest('id')->first();
        if ($latest && $latest->status !== 'validated') {
            throw ValidationException::withMessages([
                'subproject_id' => "The latest budget \"{$latest->title}\" for {$tower->name} must be validated before creating a new revision.",
            ]);
        }
    }

    /** Budget totals may use only top-level/main WBS codes, never child/BOQ codes. */
    private function assertMainWbsCodes(int|string $subprojectId, array $items): void
    {
        $mainCodes = WbsCode::with('budgetHead:id,label')
            ->where('subproject_id', $subprojectId)
            ->whereNotNull('budget_head_id')
            ->get(['code', 'budget_head_id'])
            ->keyBy(fn ($wbs) => WbsMatcher::norm($wbs->code));

        foreach (array_values($items) as $i => $it) {
            $rawCode = trim((string) ($it['wbs_code'] ?? ''));
            if ($rawCode === '') {
                continue;
            }
            $key = WbsMatcher::norm($rawCode);
            $wbs = $mainCodes->get($key);
            if (! $wbs) {
                throw ValidationException::withMessages([
                    'items' => 'Row '.($i + 1)." WBS \"{$rawCode}\" is not a main WBS code for this tower.",
                ]);
            }
            $head = trim((string) ($it['budget_head'] ?? ''));
            $wbsHead = trim((string) ($wbs->budgetHead?->label ?? ''));
            if ($head === '') {
                throw ValidationException::withMessages([
                    'items' => 'Row '.($i + 1)." must include the Budget Head assigned to WBS \"{$rawCode}\" ({$wbsHead}).",
                ]);
            }
            if (mb_strtolower($head) !== mb_strtolower($wbsHead)) {
                throw ValidationException::withMessages([
                    'items' => 'Row '.($i + 1)." WBS \"{$rawCode}\" belongs to Budget Head \"{$wbsHead}\", not \"{$head}\".",
                ]);
            }
        }
    }

    /** If the subproject has specific budget heads assigned, reject items outside that list. */
    private function assertAllowedSubprojectHeads(int|string $subprojectId, array $items): void
    {
        if (! \Illuminate\Support\Facades\Schema::hasTable('subproject_budget_heads')) {
            return;
        }
        $allowedIds = DB::table('subproject_budget_heads')
            ->where('subproject_id', $subprojectId)
            ->pluck('budget_head_id')
            ->all();
        if (empty($allowedIds)) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'subproject_id' => 'No budget heads are assigned to this subproject. Please edit the subproject and select at least one budget head first.',
            ]);
        }
        $allowedLabels = DB::table('master_options')
            ->whereIn('id', $allowedIds)
            ->pluck('label')
            ->map(fn ($l) => mb_strtolower(trim((string) $l)))
            ->all();
        $bad = [];
        foreach ($items as $i => $it) {
            $head = trim((string) ($it['budget_head'] ?? ''));
            if ($head !== '' && ! in_array(mb_strtolower($head), $allowedLabels, true)) {
                $bad[] = 'row '.($i + 1).": {$head}";
            }
        }
        if ($bad) {
            throw \Illuminate\Validation\ValidationException::withMessages([
                'items' => 'These budget heads are not allowed on this subproject: '.implode(', ', array_slice($bad, 0, 8)).'.',
            ]);
        }
    }
}
