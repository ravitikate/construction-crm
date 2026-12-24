<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Scale indexes for high-volume ERP installations:
 * ~10,000 projects, ~100,000 subprojects, 1,000,000+ (10L+) WOs & POs.
 * Every addition is idempotent and guards table/column existence.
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
                // Index already exists on this database
            }
        };

        // Projects & Subprojects
        $add('projects', ['client_id', 'is_active'], 'idx_scale_proj_client_active');
        $add('projects', ['status', 'is_active'], 'idx_scale_proj_status_active');
        $add('subprojects', ['project_id', 'is_active', 'name'], 'idx_scale_sub_proj_active_name');

        // Budgets & Budget Items
        $add('budgets', ['project_id', 'subproject_id', 'status'], 'idx_scale_budgets_proj_sub_status');
        $add('budget_items', ['budget_id', 'budget_head'], 'idx_scale_bi_bid_head');
        $add('budget_items', ['wbs_code'], 'idx_scale_bi_wbs');

        // Work Orders (10L+ scale)
        $add('work_orders', ['project_id', 'subproject_id', 'status'], 'idx_scale_wo_proj_sub_status');
        $add('work_orders', ['vendor_id', 'status'], 'idx_scale_wo_vendor_status');
        $add('work_orders', ['order_date'], 'idx_scale_wo_order_date');
        $add('work_order_items', ['wbs_code'], 'idx_scale_woi_wbs');

        // Purchase Orders (10L+ scale)
        $add('purchase_orders', ['project_id', 'subproject_id', 'status'], 'idx_scale_po_proj_sub_status');
        $add('purchase_orders', ['vendor_id', 'status'], 'idx_scale_po_vendor_status');
        $add('purchase_orders', ['order_date'], 'idx_scale_po_order_date');
        $add('purchase_order_items', ['wbs_code'], 'idx_scale_poi_wbs');

        // Bills, Approvals & Payments
        $add('abstract_bills', ['work_order_id', 'status'], 'idx_scale_abs_wo_status');
        $add('abstract_bills', ['status', 'submitted_at'], 'idx_scale_abs_status_sub');
        $add('abstract_approvals', ['approver_id', 'status'], 'idx_scale_aa_approver_status');
        $add('abstract_approvals', ['abstract_bill_id', 'level'], 'idx_scale_aa_bill_level');
        $add('tax_bills', ['abstract_bill_id', 'status'], 'idx_scale_tb_bill_status');
        $add('tax_bills', ['status', 'submitted_at'], 'idx_scale_tb_status_sub');
        $add('payments', ['abstract_bill_id'], 'idx_scale_pay_bill');
        $add('payments', ['payment_date'], 'idx_scale_pay_date');

        // Bidding, WBS, Products
        $add('bids', ['project_id', 'subproject_id', 'status'], 'idx_scale_bids_proj_sub_status');
        $add('bids', ['vendor_id', 'status'], 'idx_scale_bids_vendor_status');
        $add('bids', ['due_date'], 'idx_scale_bids_due');
        $add('wbs_codes', ['budget_head_id', 'subproject_id'], 'idx_scale_wbs_head_sub');
        $add('wbs_codes', ['code'], 'idx_scale_wbs_code');
        $add('products', ['category', 'is_active'], 'idx_scale_prod_cat_active');
        $add('subproject_budget_heads', ['budget_head_id', 'subproject_id'], 'idx_scale_sbh_head_sub');
    }

    public function down(): void
    {
        // Non-destructive rollback
    }
};
