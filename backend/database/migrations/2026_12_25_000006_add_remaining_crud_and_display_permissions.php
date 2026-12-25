<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $permissions = [
            // 1. Tax Bills: create, edit
            ['module' => 'tax_bills', 'action' => 'create', 'label' => 'Create Tax Bill', 'description' => 'Create / submit a new tax bill from an approved abstract.'],
            ['module' => 'tax_bills', 'action' => 'edit', 'label' => 'Edit Tax Bill', 'description' => 'Edit / resubmit a tax bill.'],

            // 2. Approval Sequence: create, edit
            ['module' => 'approval_flows', 'action' => 'create', 'label' => 'Create Approval Sequence', 'description' => 'Create a new approval sequence for a project/tower.'],
            ['module' => 'approval_flows', 'action' => 'edit', 'label' => 'Edit Approval Sequence', 'description' => 'Edit an existing approval sequence.'],

            // 3. Roles & Permissions: create, edit
            ['module' => 'permissions', 'action' => 'create', 'label' => 'Create Role', 'description' => 'Create new roles in Roles & Permissions.'],
            ['module' => 'permissions', 'action' => 'edit', 'label' => 'Edit Role', 'description' => 'Edit role permissions in Roles & Permissions.'],

            // 4. Instance Debits: edit, delete
            ['module' => 'instance_debits', 'action' => 'edit', 'label' => 'Edit Instance Debit', 'description' => 'Edit assigned one-time instance debits.'],
            ['module' => 'instance_debits', 'action' => 'delete', 'label' => 'Delete Instance Debit', 'description' => 'Delete pending one-time instance debits.'],

            // 5. Heads & WBS: create, edit, delete
            ['module' => 'wbs', 'action' => 'create', 'label' => 'Create WBS / Head', 'description' => 'Create new budget heads and WBS codes.'],
            ['module' => 'wbs', 'action' => 'edit', 'label' => 'Edit WBS / Head', 'description' => 'Edit existing budget heads and WBS codes.'],
            ['module' => 'wbs', 'action' => 'delete', 'label' => 'Delete WBS / Head', 'description' => 'Delete budget heads and WBS codes.'],

            // 6. Branding Settings: create, edit, delete
            ['module' => 'branding', 'action' => 'create', 'label' => 'Upload Branding', 'description' => 'Upload new light/dark logos or favicon.'],
            ['module' => 'branding', 'action' => 'edit', 'label' => 'Edit Branding', 'description' => 'Replace / update logos and favicon.'],
            ['module' => 'branding', 'action' => 'delete', 'label' => 'Reset / Delete Branding', 'description' => 'Reset or delete custom logos and favicon.'],

            // 7. Display Settings: per-section access
            ['module' => 'display_settings', 'action' => 'pagination', 'label' => 'Pagination Section', 'description' => 'Access the Default rows per page section.'],
            ['module' => 'display_settings', 'action' => 'background', 'label' => 'Background Color Section', 'description' => 'Access the Light/Dark mode background color picker.'],
            ['module' => 'display_settings', 'action' => 'palette', 'label' => 'Color Palette Section', 'description' => 'Access the Theme color palette selector.'],
            ['module' => 'display_settings', 'action' => 'typography', 'label' => 'Typography Section', 'description' => 'Access the Font & Font size settings.'],
            ['module' => 'display_settings', 'action' => 'reset', 'label' => 'Reset Appearance Button', 'description' => 'Use the Reset to default appearance button.'],

            // 8. Email Templates: create, edit
            ['module' => 'email_templates', 'action' => 'create', 'label' => 'Create Email Template', 'description' => 'Create new email templates.'],
            ['module' => 'email_templates', 'action' => 'edit', 'label' => 'Edit Email Template', 'description' => 'Edit and save existing email templates.'],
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

        // Preserve seamless access for roles that already have the corresponding manage/create permissions
        $grantFromExisting = [
            'bills.invoice' => ['tax_bills.create', 'tax_bills.edit'],
            'approval_flows.manage' => ['approval_flows.create', 'approval_flows.edit'],
            'permissions.manage' => ['permissions.create', 'permissions.edit'],
            'instance_debits.create' => ['instance_debits.edit', 'instance_debits.delete'],
            'wbs.manage' => ['wbs.create', 'wbs.edit', 'wbs.delete'],
            'branding.manage' => ['branding.create', 'branding.edit', 'branding.delete'],
            'display_settings.manage' => [
                'display_settings.pagination',
                'display_settings.background',
                'display_settings.palette',
                'display_settings.typography',
                'display_settings.reset',
            ],
            'email_templates.manage' => ['email_templates.create', 'email_templates.edit'],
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
            ['tax_bills', ['create', 'edit']],
            ['approval_flows', ['create', 'edit']],
            ['permissions', ['create', 'edit']],
            ['instance_debits', ['edit', 'delete']],
            ['wbs', ['create', 'edit', 'delete']],
            ['branding', ['create', 'edit', 'delete']],
            ['display_settings', ['pagination', 'background', 'palette', 'typography', 'reset']],
            ['email_templates', ['create', 'edit']],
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
