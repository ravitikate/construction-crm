<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $permissions = [
            // Heads & WBS (dedicated module)
            ['module' => 'wbs', 'action' => 'view', 'label' => 'View Heads & WBS', 'description' => 'View the Heads & WBS tab in projects and settings.'],
            ['module' => 'wbs', 'action' => 'manage', 'label' => 'Manage Heads & WBS', 'description' => 'Create, edit, and delete WBS codes and budget heads.'],

            // Abstract Bills extra tab / button permissions
            ['module' => 'bills', 'action' => 'topsheet', 'label' => 'Top Sheet PDF', 'description' => 'View and download the Top Sheet tab / PDF.'],
            ['module' => 'bills', 'action' => 'delay_report', 'label' => 'Delay Bill Report', 'description' => 'View the Delay Bill Report sidebar tab.'],
            ['module' => 'bills', 'action' => 'hold_release', 'label' => 'Release Hold', 'description' => 'Release held amounts on bills.'],

            // Payments extra tab permission
            ['module' => 'payments', 'action' => 'accounts_queue', 'label' => 'Accounts Queue', 'description' => 'View the Accounts Queue sidebar tab.'],

            // Members extra button permission
            ['module' => 'members', 'action' => 'departments', 'label' => 'Departments & Designations', 'description' => 'Open and manage Departments & Designations.'],

            // Settings sub-tabs (separate from Roles & Permissions)
            ['module' => 'branding', 'action' => 'manage', 'label' => 'Manage Branding', 'description' => 'Manage logos, favicon, and branding settings.'],
            ['module' => 'display_settings', 'action' => 'manage', 'label' => 'Manage Display Settings', 'description' => 'Manage theme, formatting, and display preferences.'],
            ['module' => 'notification_settings', 'action' => 'manage', 'label' => 'Manage Notification Settings', 'description' => 'Configure SMS, email, and in-app notification channels.'],
            ['module' => 'email_templates', 'action' => 'manage', 'label' => 'Manage Email Templates', 'description' => 'Edit and reset dynamic email templates.'],
            ['module' => 'modules', 'action' => 'manage', 'label' => 'Manage Modules', 'description' => 'Enable or disable application modules.'],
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

        // Preserve seamless access for existing roles
        $grantFromExisting = [
            'masters.manage' => ['wbs.view', 'wbs.manage'],
            'bills.view' => ['bills.topsheet', 'bills.delay_report'],
            'bills.debit' => ['bills.hold_release'],
            'payments.view' => ['payments.accounts_queue'],
            'members.edit' => ['members.departments'],
            'permissions.manage' => [
                'branding.manage',
                'display_settings.manage',
                'notification_settings.manage',
                'email_templates.manage',
                'modules.manage',
            ],
        ];

        foreach ($grantFromExisting as $sourceKey => $targetKeys) {
            [$srcMod, $srcAct] = explode('.', $sourceKey);
            $srcId = DB::table('permissions')->where('module', $srcMod)->where('action', $srcAct)->value('id');
            if (! $srcId) {
                continue;
            }
            $roleIds = DB::table('permission_role')->where('permission_id', $srcId)->pluck('role_id');
            foreach ($roleIds as $roleId) {
                foreach ($targetKeys as $targetKey) {
                    if (! empty($ids[$targetKey])) {
                        DB::table('permission_role')->insertOrIgnore([
                            'role_id' => $roleId,
                            'permission_id' => $ids[$targetKey],
                        ]);
                    }
                }
            }
        }
    }

    public function down(): void
    {
        $targets = [
            ['wbs', ['view', 'manage']],
            ['bills', ['topsheet', 'delay_report', 'hold_release']],
            ['payments', ['accounts_queue']],
            ['members', ['departments']],
            ['branding', ['manage']],
            ['display_settings', ['manage']],
            ['notification_settings', ['manage']],
            ['email_templates', ['manage']],
            ['modules', ['manage']],
        ];

        foreach ($targets as [$module, $actions]) {
            $permissionIds = DB::table('permissions')
                ->where('module', $module)
                ->whereIn('action', $actions)
                ->pluck('id');
            DB::table('permission_role')->whereIn('permission_id', $permissionIds)->delete();
            DB::table('permissions')->whereIn('id', $permissionIds)->delete();
        }
    }
};
