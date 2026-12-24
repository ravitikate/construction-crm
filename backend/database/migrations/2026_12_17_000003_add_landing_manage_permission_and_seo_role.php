<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Introduces the `landing.manage` permission and the `seo` role.
 * The SEO role owns the public landing page: section visibility, every
 * content block, pricing and the SEO/social metadata — without gaining
 * access to any operational CRM data. Super Admin keeps full access.
 * Idempotent so it is safe on existing and fresh installs.
 */
return new class extends Migration
{
    private const ROLE_SLUG = 'seo';

    public function up(): void
    {
        if (! Schema::hasTable('permissions') || ! Schema::hasTable('roles') || ! Schema::hasTable('permission_role')) {
            return;
        }

        // 1. The landing.manage permission.
        DB::table('permissions')->updateOrInsert(
            ['module' => 'landing', 'action' => 'manage'],
            ['label' => 'Manage Landing', 'description' => 'Manage every section, content block, pricing and SEO metadata of the public landing page.', 'created_at' => now(), 'updated_at' => now()]
        );
        $landingId = DB::table('permissions')->where('module', 'landing')->where('action', 'manage')->value('id');
        $dashboardId = DB::table('permissions')->where('module', 'dashboard')->where('action', 'view')->value('id');

        // 2. Super Admin keeps full access (it does not go through this list anywhere, but keep the matrix complete).
        $superAdminId = DB::table('roles')->where('slug', 'super-admin')->value('id');
        if ($superAdminId && $landingId) {
            DB::table('permission_role')->updateOrInsert(
                ['role_id' => $superAdminId, 'permission_id' => $landingId]
            );
        }

        // 3. The SEO role.
        $seoRoleId = DB::table('roles')->where('slug', self::ROLE_SLUG)->value('id');
        if (! $seoRoleId) {
            $seoRoleId = DB::table('roles')->insertGetId([
                'name' => 'SEO',
                'slug' => self::ROLE_SLUG,
                'description' => 'Owns the public landing page: sections, content, pricing and SEO metadata.',
                'is_protected' => false,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        // 4. Grant exactly what the role needs to sign in and edit the landing page.
        foreach (array_filter([$landingId, $dashboardId]) as $permissionId) {
            DB::table('permission_role')->updateOrInsert(
                ['role_id' => $seoRoleId, 'permission_id' => $permissionId]
            );
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('permissions') || ! Schema::hasTable('roles') || ! Schema::hasTable('permission_role')) {
            return;
        }

        $landingId = DB::table('permissions')->where('module', 'landing')->where('action', 'manage')->value('id');
        $seoRoleId = DB::table('roles')->where('slug', self::ROLE_SLUG)->value('id');

        if ($seoRoleId) {
            DB::table('permission_role')->where('role_id', $seoRoleId)->delete();
            DB::table('roles')->where('id', $seoRoleId)->delete();
        }

        if ($landingId) {
            DB::table('permission_role')->where('permission_id', $landingId)->delete();
            DB::table('permissions')->where('id', $landingId)->delete();
        }
    }
};
