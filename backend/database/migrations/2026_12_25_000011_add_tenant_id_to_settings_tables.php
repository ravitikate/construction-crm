<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private array $tables = [
        'departments',
        'designations',
        'custom_dashboards',
        'custom_notifications',
        'master_options',
    ];

    public function up(): void
    {
        foreach ($this->tables as $tableName) {
            if (! Schema::hasTable($tableName) || Schema::hasColumn($tableName, 'tenant_id')) {
                continue;
            }
            Schema::table($tableName, function (Blueprint $table) {
                $table->foreignId('tenant_id')->nullable()->after('id')->constrained('saas_tenants')->nullOnDelete();
            });
        }

        // Backfill existing company-specific rows to tenant #1 (#1 = primary tenant)
        // Note: master_options & custom_dashboards keep tenant_id = null only for shared defaults,
        // while departments/designations/custom_notifications belong strictly to tenant #1.
        $primaryTenantId = DB::table('saas_tenants')->orderBy('id')->value('id');
        if ($primaryTenantId) {
            foreach (['departments', 'designations', 'custom_notifications'] as $tbl) {
                if (Schema::hasTable($tbl) && Schema::hasColumn($tbl, 'tenant_id')) {
                    DB::table($tbl)->whereNull('tenant_id')->update(['tenant_id' => $primaryTenantId]);
                }
            }
        }
    }

    public function down(): void
    {
        foreach ($this->tables as $tableName) {
            if (Schema::hasTable($tableName) && Schema::hasColumn($tableName, 'tenant_id')) {
                Schema::table($tableName, function (Blueprint $table) {
                    $table->dropConstrainedForeignId('tenant_id');
                });
            }
        }
    }
};
