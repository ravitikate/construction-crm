<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private array $indexes = [
        'projects' => [
            [['tenant_id', 'name', 'id'], 'idx_proj_tenant_name_id'],
            [['tenant_id', 'is_active', 'name', 'id'], 'idx_proj_tenant_active_name'],
        ],
        'subprojects' => [
            [['tenant_id', 'project_id', 'name', 'id'], 'idx_subproj_tenant_proj_name'],
            [['tenant_id', 'building_type_id', 'name', 'id'], 'idx_subproj_tenant_type_name'],
        ],
        'clients' => [
            [['tenant_id', 'name', 'id'], 'idx_clients_tenant_name_id'],
        ],
        'billing_companies' => [
            [['tenant_id', 'name', 'id'], 'idx_billco_tenant_name_id'],
        ],
        'vendors' => [
            [['tenant_id', 'name', 'id'], 'idx_vendors_tenant_name_id'],
        ],
        'users' => [
            [['tenant_id', 'name', 'id'], 'idx_users_tenant_name_id'],
            [['tenant_id', 'user_type', 'name', 'id'], 'idx_users_tenant_type_name'],
        ],
        'products' => [
            [['tenant_id', 'name', 'id'], 'idx_products_tenant_name_id'],
            [['tenant_id', 'is_active', 'name', 'id'], 'idx_products_tenant_active_name'],
        ],
    ];

    public function up(): void
    {
        foreach ($this->indexes as $tableName => $indexes) {
            if (! Schema::hasTable($tableName) || ! Schema::hasColumn($tableName, 'tenant_id')) {
                continue;
            }

            foreach ($indexes as [$columns, $name]) {
                Schema::table($tableName, function (Blueprint $table) use ($columns, $name) {
                    $table->index($columns, $name);
                });
            }
        }

    }

    public function down(): void
    {
        foreach ($this->indexes as $tableName => $indexes) {
            if (! Schema::hasTable($tableName) || ! Schema::hasColumn($tableName, 'tenant_id')) {
                continue;
            }

            foreach ($indexes as [, $name]) {
                Schema::table($tableName, function (Blueprint $table) use ($name) {
                    $table->dropIndex($name);
                });
            }
        }

    }
};
