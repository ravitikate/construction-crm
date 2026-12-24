<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Additional dedicated indexes for budgets, budget_items, wbs_codes,
 * and project/subproject/building-type budget head relations.
 */
return new class extends Migration
{
    public function up(): void
    {
        $add = function (string $table, array $columns, string $name) {
            if (! Schema::hasTable($table)) {
                return;
            }
            foreach ($columns as $col) {
                if (! Schema::hasColumn($table, $col)) {
                    return;
                }
            }
            try {
                Schema::table($table, function (Blueprint $t) use ($columns, $name) {
                    $t->index($columns, $name);
                });
            } catch (\Throwable $e) {
                // Already exists
            }
        };

        $add('budgets', ['subproject_id', 'status'], 'idx_bw_budgets_sub_status');
        $add('budgets', ['created_by'], 'idx_bw_budgets_created_by');
        $add('budgets', ['created_at'], 'idx_bw_budgets_created_at');
        $add('budget_items', ['budget_head', 'wbs_code'], 'idx_bw_bi_head_wbs');
        $add('budget_items', ['type'], 'idx_bw_bi_type');
        $add('budget_items', ['tds_percent'], 'idx_bw_bi_tds');
        $add('wbs_codes', ['subproject_id', 'code'], 'idx_bw_wbs_sub_code');
        $add('wbs_codes', ['budget_head_id', 'code'], 'idx_bw_wbs_head_code');
        $add('wbs_codes', ['tds_percent'], 'idx_bw_wbs_tds');
        $add('project_budget_heads', ['project_id', 'budget_head_id'], 'idx_bw_pbh_proj_head');
        $add('project_budget_heads', ['budget_head_id'], 'idx_bw_pbh_head');
        $add('subproject_budget_heads', ['subproject_id', 'budget_head_id'], 'idx_bw_sbh_sub_head');
        $add('building_type_heads', ['building_type_id', 'budget_head_id'], 'idx_bw_bth_bt_head');
        $add('building_type_heads', ['budget_head_id'], 'idx_bw_bth_head');
    }

    public function down(): void
    {
        // Non-destructive rollback
    }
};
