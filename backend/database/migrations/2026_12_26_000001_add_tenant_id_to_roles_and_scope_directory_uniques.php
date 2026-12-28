<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('roles', 'tenant_id')) {
            Schema::table('roles', function (Blueprint $table) {
                $table->unsignedBigInteger('tenant_id')->nullable()->after('id')->index();
            });
        }

        // Replace global unique on roles.slug with composite (tenant_id, slug)
        try {
            Schema::table('roles', function (Blueprint $table) {
                $table->dropUnique('roles_slug_unique');
            });
        } catch (\Throwable $e) {
            // index already dropped
        }
        try {
            Schema::table('roles', function (Blueprint $table) {
                $table->unique(['tenant_id', 'slug'], 'roles_tenant_slug_unique');
            });
        } catch (\Throwable $e) {
            // index already exists
        }

        // Replace global unique on departments.name with composite (tenant_id, name)
        try {
            Schema::table('departments', function (Blueprint $table) {
                $table->dropUnique('departments_name_unique');
            });
        } catch (\Throwable $e) {
        }
        try {
            Schema::table('departments', function (Blueprint $table) {
                $table->unique(['tenant_id', 'name'], 'departments_tenant_name_unique');
            });
        } catch (\Throwable $e) {
        }

        // Replace global unique on designations.name with composite (tenant_id, name)
        try {
            Schema::table('designations', function (Blueprint $table) {
                $table->dropUnique('designations_name_unique');
            });
        } catch (\Throwable $e) {
        }
        try {
            Schema::table('designations', function (Blueprint $table) {
                $table->unique(['tenant_id', 'name'], 'designations_tenant_name_unique');
            });
        } catch (\Throwable $e) {
        }

        // Assign existing non-super-admin roles to tenant #1 (Visioner One)
        DB::table('roles')
            ->whereNull('tenant_id')
            ->where('slug', '!=', 'super-admin')
            ->update(['tenant_id' => 1]);

        // Clone starter roles + permissions for every other existing company (tenant_id != 1)
        $templateRoles = DB::table('roles')
            ->where('tenant_id', 1)
            ->whereNotIn('slug', ['super-admin', 'seo'])
            ->get();

        $otherTenants = DB::table('saas_tenants')
            ->where('id', '!=', 1)
            ->pluck('id');

        $saasPermIds = DB::table('permissions')
            ->where('module', 'saas')
            ->pluck('id')
            ->all();

        foreach ($otherTenants as $tid) {
            foreach ($templateRoles as $tpl) {
                $existing = DB::table('roles')
                    ->where('tenant_id', $tid)
                    ->where('slug', $tpl->slug)
                    ->first();

                if ($existing) {
                    $newRoleId = $existing->id;
                } else {
                    $newRoleId = DB::table('roles')->insertGetId([
                        'tenant_id' => $tid,
                        'name' => $tpl->name,
                        'slug' => $tpl->slug,
                        'description' => $tpl->description,
                        'is_protected' => $tpl->slug === 'company-admin' ? 1 : 0,
                        'created_at' => now(),
                        'updated_at' => now(),
                    ]);

                    $permIds = DB::table('permission_role')
                        ->where('role_id', $tpl->id)
                        ->when(! empty($saasPermIds), fn ($q) => $q->whereNotIn('permission_id', $saasPermIds))
                        ->pluck('permission_id')
                        ->all();

                    $rows = array_map(fn ($pid) => [
                        'role_id' => $newRoleId,
                        'permission_id' => $pid,
                    ], $permIds);

                    if (! empty($rows)) {
                        DB::table('permission_role')->insertOrIgnore($rows);
                    }
                }

                // Reassign this tenant's users who still point at the tenant #1 role
                DB::table('users')
                    ->where('tenant_id', $tid)
                    ->where('role_id', $tpl->id)
                    ->update(['role_id' => $newRoleId]);
            }
        }
    }

    public function down(): void
    {
        try {
            Schema::table('roles', fn (Blueprint $t) => $t->dropUnique('roles_tenant_slug_unique'));
            Schema::table('roles', fn (Blueprint $t) => $t->unique('slug', 'roles_slug_unique'));
        } catch (\Throwable $e) {
        }

        try {
            Schema::table('departments', fn (Blueprint $t) => $t->dropUnique('departments_tenant_name_unique'));
            Schema::table('departments', fn (Blueprint $t) => $t->unique('name', 'departments_name_unique'));
        } catch (\Throwable $e) {
        }

        try {
            Schema::table('designations', fn (Blueprint $t) => $t->dropUnique('designations_tenant_name_unique'));
            Schema::table('designations', fn (Blueprint $t) => $t->unique('name', 'designations_name_unique'));
        } catch (\Throwable $e) {
        }

        if (Schema::hasColumn('roles', 'tenant_id')) {
            Schema::table('roles', fn (Blueprint $t) => $t->dropColumn('tenant_id'));
        }
    }
};
