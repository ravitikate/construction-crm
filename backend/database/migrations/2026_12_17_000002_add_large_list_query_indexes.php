<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        $indexes = [
            'users' => [['name', 'id']],
            'clients' => [['name', 'id']],
            'billing_companies' => [['name', 'id']],
            'vendors' => [['name', 'id']],
            'projects' => [['name', 'id']],
            'subprojects' => [['project_id', 'name', 'id']],
            'work_orders' => [['status', 'id'], ['vendor_id', 'status', 'id']],
            'budgets' => [['project_id', 'subproject_id', 'id']],
            'abstract_bills' => [['status', 'id'], ['work_order_id', 'id'], ['submitted_at', 'id']],
            'payments' => [['abstract_bill_id', 'id']],
            'tax_bills' => [['status', 'id'], ['abstract_bill_id', 'id']],
            'purchase_orders' => [['status', 'id'], ['vendor_id', 'status', 'id']],
            'notification_logs' => [['channel', 'id']],
        ];

        foreach ($indexes as $tableName => $tableIndexes) {
            if (! Schema::hasTable($tableName)) {
                continue;
            }

            Schema::table($tableName, function (Blueprint $table) use ($tableIndexes) {
                foreach ($tableIndexes as $columns) {
                    $table->index($columns);
                }
            });
        }
    }

    public function down(): void
    {
        $indexes = [
            'users' => [['name', 'id']],
            'clients' => [['name', 'id']],
            'billing_companies' => [['name', 'id']],
            'vendors' => [['name', 'id']],
            'projects' => [['name', 'id']],
            'subprojects' => [['project_id', 'name', 'id']],
            'work_orders' => [['status', 'id'], ['vendor_id', 'status', 'id']],
            'budgets' => [['project_id', 'subproject_id', 'id']],
            'abstract_bills' => [['status', 'id'], ['work_order_id', 'id'], ['submitted_at', 'id']],
            'payments' => [['abstract_bill_id', 'id']],
            'tax_bills' => [['status', 'id'], ['abstract_bill_id', 'id']],
            'purchase_orders' => [['status', 'id'], ['vendor_id', 'status', 'id']],
            'notification_logs' => [['channel', 'id']],
        ];

        foreach ($indexes as $tableName => $tableIndexes) {
            if (! Schema::hasTable($tableName)) {
                continue;
            }

            Schema::table($tableName, function (Blueprint $table) use ($tableIndexes) {
                foreach ($tableIndexes as $columns) {
                    $table->dropIndex($columns);
                }
            });
        }
    }
};
