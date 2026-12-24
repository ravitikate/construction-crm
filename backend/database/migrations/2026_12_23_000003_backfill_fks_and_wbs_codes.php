<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Backfill real foreign-key links for existing seeded/imported rows so
 * budget_head_id, wbs_code_id, wbs_codes, and project_budget_heads are
 * populated instead of staying NULL / empty.
 */
return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('budget_items') || ! Schema::hasTable('master_options') || ! Schema::hasTable('wbs_codes')) {
            return;
        }

        $now = now();

        // 1. Ensure every distinct budget_head text in budget_items exists in master_options
        //    and backfill budget_items.budget_head_id.
        $headMap = DB::table('master_options')
            ->where('type', 'budget_head')
            ->pluck('id', 'label')
            ->all();

        $distinctHeads = DB::table('budget_items')
            ->whereNotNull('budget_head')
            ->where('budget_head', '!=', '')
            ->distinct()
            ->pluck('budget_head');

        foreach ($distinctHeads as $label) {
            $trimmed = trim((string) $label);
            if ($trimmed === '') continue;
            $headId = $headMap[$trimmed] ?? null;
            if (! $headId) {
                $headId = DB::table('master_options')->insertGetId([
                    'type' => 'budget_head',
                    'label' => $trimmed,
                    'is_active' => true,
                    'sort_order' => 0,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                $headMap[$trimmed] = $headId;
            }
            DB::table('budget_items')
                ->where('budget_head', $label)
                ->whereNull('budget_head_id')
                ->update(['budget_head_id' => $headId]);
        }

        // 2. Populate project_budget_heads from budgets + budget_items.
        if (Schema::hasTable('project_budget_heads') && Schema::hasTable('budgets')) {
            $projHeads = DB::table('budget_items')
                ->join('budgets', 'budgets.id', '=', 'budget_items.budget_id')
                ->whereNotNull('budget_items.budget_head_id')
                ->select('budgets.project_id', 'budget_items.budget_head_id')
                ->distinct()
                ->get();

            foreach ($projHeads as $ph) {
                $exists = DB::table('project_budget_heads')
                    ->where('project_id', $ph->project_id)
                    ->where('budget_head_id', $ph->budget_head_id)
                    ->exists();
                if (! $exists) {
                    DB::table('project_budget_heads')->insert([
                        'project_id' => $ph->project_id,
                        'budget_head_id' => $ph->budget_head_id,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                }
            }
        }

        // 3. Ensure every distinct wbs_code in budget_items exists in wbs_codes
        //    and backfill budget_items.wbs_code_id.
        $wbsMap = DB::table('wbs_codes')->pluck('id', 'code')->all();

        $budgetItemColumns = ['budget_items.id', 'budget_items.wbs_code', 'budget_items.budget_head_id', 'budgets.subproject_id'];
        foreach (['description', 'tds_percent'] as $optionalColumn) {
            if (Schema::hasColumn('budget_items', $optionalColumn)) {
                $budgetItemColumns[] = "budget_items.{$optionalColumn}";
            }
        }

        $biRows = DB::table('budget_items')
            ->join('budgets', 'budgets.id', '=', 'budget_items.budget_id')
            ->whereNotNull('budget_items.wbs_code')
            ->where('budget_items.wbs_code', '!=', '')
            ->select($budgetItemColumns)
            ->get();

        foreach ($biRows as $row) {
            $code = trim((string) $row->wbs_code);
            if ($code === '') continue;
            $wbsId = $wbsMap[$code] ?? null;
            if (! $wbsId) {
                $wbsId = DB::table('wbs_codes')->insertGetId([
                    'subproject_id' => $row->subproject_id,
                    'code' => $code,
                    'budget_head_id' => $row->budget_head_id,
                    'description' => $row->description ?? null,
                    'tds_percent' => $row->tds_percent ?? null,
                    'created_at' => $now,
                    'updated_at' => $now,
                ]);
                $wbsMap[$code] = $wbsId;
            }
            DB::table('budget_items')->where('id', $row->id)->whereNull('wbs_code_id')->update(['wbs_code_id' => $wbsId]);
        }

        // 4. Backfill work_order_items.wbs_code_id and purchase_order_items.wbs_code_id.
        foreach ([
            ['table' => 'work_order_items', 'parent' => 'work_orders', 'fk' => 'work_order_id'],
            ['table' => 'purchase_order_items', 'parent' => 'purchase_orders', 'fk' => 'purchase_order_id'],
        ] as $cfg) {
            if (! Schema::hasTable($cfg['table']) || ! Schema::hasColumn($cfg['table'], 'wbs_code_id')) {
                continue;
            }
            $rows = DB::table($cfg['table'])
                ->join($cfg['parent'], $cfg['parent'].'.id', '=', $cfg['table'].'.'.$cfg['fk'])
                ->whereNotNull($cfg['table'].'.wbs_code')
                ->where($cfg['table'].'.wbs_code', '!=', '')
                ->whereNull($cfg['table'].'.wbs_code_id')
                ->select($cfg['table'].'.id', $cfg['table'].'.wbs_code', $cfg['table'].'.description', $cfg['parent'].'.subproject_id')
                ->get();

            foreach ($rows as $row) {
                $code = trim((string) $row->wbs_code);
                if ($code === '') continue;
                $wbsId = $wbsMap[$code] ?? null;
                if (! $wbsId) {
                    $wbsId = DB::table('wbs_codes')->insertGetId([
                        'subproject_id' => $row->subproject_id,
                        'code' => $code,
                        'budget_head_id' => null,
                        'description' => $row->description,
                        'tds_percent' => null,
                        'created_at' => $now,
                        'updated_at' => $now,
                    ]);
                    $wbsMap[$code] = $wbsId;
                }
                DB::table($cfg['table'])->where('id', $row->id)->update(['wbs_code_id' => $wbsId]);
            }
        }
    }

    public function down(): void
    {
        // Non-destructive backfill
    }
};
