<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('custom_dashboards')) {
            Schema::create('custom_dashboards', function (Blueprint $table) {
                $table->id();
                $table->string('name');
                $table->text('description')->nullable();
                $table->boolean('is_default')->default(false);
                $table->unsignedTinyInteger('fy_start_month')->default(4); // 4 = April (FY Apr-Mar)
                $table->json('config');
                $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();
            });
        }

        // Seed default combined Executive Dashboard if none exists
        if (DB::table('custom_dashboards')->count() === 0) {
            $defaultConfig = [
                'widgets' => [
                    [
                        'id' => 'grp_projects',
                        'type' => 'kpi_group',
                        'title' => 'Projects & Orders',
                        'accent' => 'blue',
                        'span' => 'half',
                        'fields' => ['total_projects', 'active_projects', 'total_budget', 'total_wo', 'total_po'],
                    ],
                    [
                        'id' => 'grp_abstracts',
                        'type' => 'kpi_group',
                        'title' => 'Abstracts Summary',
                        'accent' => 'amber',
                        'span' => 'half',
                        'fields' => ['current_abstract', 'pending_abstract', 'total_due_abstract'],
                    ],
                    [
                        'id' => 'grp_bills',
                        'type' => 'kpi_group',
                        'title' => 'Bills Summary',
                        'accent' => 'primary',
                        'span' => 'half',
                        'fields' => ['current_bills', 'due_bills', 'delay_bills'],
                    ],
                    [
                        'id' => 'grp_payments',
                        'type' => 'kpi_group',
                        'title' => 'Payments Summary',
                        'accent' => 'green',
                        'span' => 'half',
                        'fields' => ['paid_amount', 'unpaid_amount', 'pending_amount'],
                    ],
                    [
                        'id' => 'grp_tat',
                        'type' => 'kpi_group',
                        'title' => 'TAT & Compliance',
                        'accent' => 'red',
                        'span' => 'full',
                        'fields' => ['in_tat', 'over_tat', 'timely_approved', 'delay_approved', 'timely_paid', 'delay_paid'],
                    ],
                    [
                        'id' => 'chart_fy_paid',
                        'type' => 'bar_chart',
                        'title' => 'FY Timely Paid vs Delayed Paid',
                        'chart_key' => 'fy_paid',
                        'span' => 'half',
                    ],
                    [
                        'id' => 'chart_fy_approved',
                        'type' => 'bar_chart',
                        'title' => 'FY Timely Approved vs Delayed Approved',
                        'chart_key' => 'fy_approved',
                        'span' => 'half',
                    ],
                    [
                        'id' => 'chart_fy_tat',
                        'type' => 'bar_chart',
                        'title' => 'FY In-TAT vs Over-TAT',
                        'chart_key' => 'fy_tat',
                        'span' => 'full',
                    ],
                    [
                        'id' => 'tbl_due_bills',
                        'type' => 'table',
                        'title' => 'Due & Delayed Bills (Payment Duration)',
                        'table_key' => 'due_bills',
                        'span' => 'full',
                    ],
                    [
                        'id' => 'tbl_pending_abstracts',
                        'type' => 'table',
                        'title' => 'Pending Abstracts',
                        'table_key' => 'pending_abstracts',
                        'span' => 'half',
                    ],
                    [
                        'id' => 'tbl_recent_payments',
                        'type' => 'table',
                        'title' => 'Recent Payments',
                        'table_key' => 'recent_payments',
                        'span' => 'half',
                    ],
                ],
            ];

            DB::table('custom_dashboards')->insert([
                'name' => 'Executive Dashboard',
                'description' => 'Combined KPI boxes, FY bar graphs (Timely/Delayed Paid & Approved, In-TAT/Over-TAT), and due bill tables.',
                'is_default' => true,
                'fy_start_month' => 4,
                'config' => json_encode($defaultConfig),
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        // Permissions for Custom Dashboard & FY Setting
        $permissions = [
            ['module' => 'custom_dashboard', 'action' => 'view', 'label' => 'View Custom Dashboard', 'description' => 'View the custom dashboard with KPIs, FY graphs, and tables.'],
            ['module' => 'custom_dashboard', 'action' => 'create', 'label' => 'Create Custom Dashboard', 'description' => 'Create new custom dashboard layouts.'],
            ['module' => 'custom_dashboard', 'action' => 'edit', 'label' => 'Edit Custom Dashboard', 'description' => 'Edit custom dashboard widgets, KPI boxes, graphs, and tables.'],
            ['module' => 'custom_dashboard', 'action' => 'delete', 'label' => 'Delete Custom Dashboard', 'description' => 'Delete custom dashboards.'],
            ['module' => 'custom_dashboard', 'action' => 'fy_manage', 'label' => 'Manage Financial Year (FY)', 'description' => 'Configure the Financial Year start month for dashboard graphs.'],
            ['module' => 'custom_dashboard', 'action' => 'manage', 'label' => 'Full Dashboard Builder', 'description' => 'Full admin access to build, manage, and set default custom dashboards.'],
        ];

        $now = now();
        $ids = [];
        foreach ($permissions as $permission) {
            DB::table('permissions')->updateOrInsert(
                ['module' => $permission['module'], 'action' => $permission['action']],
                [...$permission, 'created_at' => $now, 'updated_at' => $now]
            );
            $ids["{$permission['module']}.{$permission['action']}"] = DB::table('permissions')
                ->where('module', $permission['module'])
                ->where('action', $permission['action'])
                ->value('id');
        }

        // Grant custom_dashboard.view to roles with dashboard.view
        $dashViewId = DB::table('permissions')->where('module', 'dashboard')->where('action', 'view')->value('id');
        if ($dashViewId && ! empty($ids['custom_dashboard.view'])) {
            foreach (DB::table('permission_role')->where('permission_id', $dashViewId)->pluck('role_id') as $roleId) {
                DB::table('permission_role')->insertOrIgnore([
                    'role_id' => $roleId,
                    'permission_id' => $ids['custom_dashboard.view'],
                ]);
            }
        }
        // Grant all custom_dashboard.* to roles with permissions.manage
        $permManageId = DB::table('permissions')->where('module', 'permissions')->where('action', 'manage')->value('id');
        if ($permManageId) {
            foreach (DB::table('permission_role')->where('permission_id', $permManageId)->pluck('role_id') as $roleId) {
                foreach ($ids as $pid) {
                    DB::table('permission_role')->insertOrIgnore([
                        'role_id' => $roleId,
                        'permission_id' => $pid,
                    ]);
                }
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('custom_dashboards');
        $permissionIds = DB::table('permissions')->where('module', 'custom_dashboard')->pluck('id');
        DB::table('permission_role')->whereIn('permission_id', $permissionIds)->delete();
        DB::table('permissions')->whereIn('id', $permissionIds)->delete();
    }
};
