<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private array $tables = [
        'users',
        'projects',
        'subprojects',
        'clients',
        'vendors',
        'billing_companies',
        'products',
    ];

    public function up(): void
    {
        foreach ($this->tables as $tableName) {
            if (! Schema::hasTable($tableName)) {
                continue;
            }
            if (! Schema::hasColumn($tableName, 'tenant_id')) {
                Schema::table($tableName, function (Blueprint $table) {
                    $table->foreignId('tenant_id')->nullable()->after('id')->constrained('saas_tenants')->nullOnDelete();
                });
            }
        }

        // Default existing records to primary tenant (#1 Visioner One Consultants)
        $primaryTenantId = DB::table('saas_tenants')->orderBy('id')->value('id');
        if ($primaryTenantId) {
            foreach ($this->tables as $tableName) {
                if (! Schema::hasTable($tableName) || ! Schema::hasColumn($tableName, 'tenant_id')) {
                    continue;
                }
                if ($tableName === 'users') {
                    // Platform Super Admin keeps tenant_id = null so they can see all companies
                    DB::table('users')
                        ->whereNull('tenant_id')
                        ->where('user_type', '!=', 'admin')
                        ->update(['tenant_id' => $primaryTenantId]);
                } else {
                    DB::table($tableName)
                        ->whereNull('tenant_id')
                        ->update(['tenant_id' => $primaryTenantId]);
                }
            }
        }

        // Create dedicated company-admin role (all permissions EXCEPT saas.*)
        $now = now();
        $companyAdminRoleId = DB::table('roles')->where('slug', 'company-admin')->value('id');
        if (! $companyAdminRoleId) {
            $companyAdminRoleId = DB::table('roles')->insertGetId([
                'name' => 'Company Admin',
                'slug' => 'company-admin',
                'description' => 'Full admin access within their own company workspace only (no SaaS platform control).',
                'created_at' => $now,
                'updated_at' => $now,
            ]);
        }

        $nonSaasPermIds = DB::table('permissions')
            ->where('module', '!=', 'saas')
            ->pluck('id');
        foreach ($nonSaasPermIds as $pid) {
            DB::table('permission_role')->insertOrIgnore([
                'role_id' => $companyAdminRoleId,
                'permission_id' => $pid,
            ]);
        }

        // Link tenant owners to their own tenant_id and reassign away from super-admin
        $tenants = DB::table('saas_tenants')->whereNotNull('owner_email')->get(['id', 'owner_email']);
        foreach ($tenants as $t) {
            if ($t->id === $primaryTenantId) {
                continue;
            }
            DB::table('users')
                ->where('email', $t->owner_email)
                ->where('user_type', '!=', 'admin')
                ->update([
                    'tenant_id' => $t->id,
                    'role_id' => $companyAdminRoleId,
                ]);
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
