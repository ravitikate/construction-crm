<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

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
                // Index already exists on this installation
            }
        };

        $add('projects', ['is_active', 'name'], 'idx_projects_active_name');
        $add('subprojects', ['project_id', 'name'], 'idx_subprojects_proj_name');
        $add('subproject_user', ['user_id', 'subproject_id'], 'idx_subproj_user_rev');
        $add('wbs_codes', ['subproject_id', 'budget_head_id'], 'idx_wbs_subproj_head');
        $add('budget_items', ['budget_id', 'wbs_code'], 'idx_budget_items_bid_wbs');
        $add('work_order_items', ['work_order_id', 'wbs_code'], 'idx_wo_items_woid_wbs');
        $add('notification_logs', ['created_at'], 'idx_notif_logs_created');
    }

    public function down(): void
    {
        // Non-destructive rollback
    }
};
