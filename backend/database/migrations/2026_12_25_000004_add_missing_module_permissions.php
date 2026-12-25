<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $permissions = [
            // Products Catalog (new RBAC module)
            ['module' => 'products', 'action' => 'view', 'label' => 'View Products', 'description' => 'View the products catalog list.'],
            ['module' => 'products', 'action' => 'create', 'label' => 'Create Products', 'description' => 'Add new products to the catalog.'],
            ['module' => 'products', 'action' => 'edit', 'label' => 'Edit Products', 'description' => 'Edit existing products in the catalog.'],
            ['module' => 'products', 'action' => 'delete', 'label' => 'Delete Products', 'description' => 'Delete products from the catalog.'],

            // Instance Debits (new RBAC module)
            ['module' => 'instance_debits', 'action' => 'view', 'label' => 'View Instance Debits', 'description' => 'View one-time instance debits list.'],
            ['module' => 'instance_debits', 'action' => 'create', 'label' => 'Assign Instance Debits', 'description' => 'Assign one-time instance debits to employees.'],

            // Expected Date Extension Requests (new RBAC module)
            ['module' => 'date_extensions', 'action' => 'view', 'label' => 'View Date Extensions', 'description' => 'View expected date extension requests on WO/PO.'],
            ['module' => 'date_extensions', 'action' => 'create', 'label' => 'Request Date Extensions', 'description' => 'Submit expected date extension requests for expired WO/PO.'],
            ['module' => 'date_extensions', 'action' => 'approve', 'label' => 'Approve / Reject Date Extensions', 'description' => 'Approve or reject WO/PO expected date extension requests.'],

            // Tax Bills view permission
            ['module' => 'tax_bills', 'action' => 'view', 'label' => 'View Tax Bills', 'description' => 'View submitted tax bills and their approval chain.'],

            // Abstract Bills edit permission
            ['module' => 'bills', 'action' => 'edit', 'label' => 'Edit Abstract Bills', 'description' => 'Edit draft abstract bills.'],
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

        // Preserve seamless access for existing roles that already used these screens via proxy permissions
        $grantFromExisting = [
            'vendors.view' => ['products.view'],
            'vendors.create' => ['products.create'],
            'vendors.edit' => ['products.edit'],
            'vendors.delete' => ['products.delete'],
            'payments.create' => ['instance_debits.view', 'instance_debits.create'],
            'bills.view' => ['tax_bills.view'],
            'bills.create' => ['bills.edit'],
            'work_orders.view' => ['date_extensions.view', 'date_extensions.create'],
            'work_orders.edit' => ['date_extensions.view', 'date_extensions.approve'],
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
            ['products', ['view', 'create', 'edit', 'delete']],
            ['instance_debits', ['view', 'create']],
            ['date_extensions', ['view', 'create', 'approve']],
            ['tax_bills', ['view']],
            ['bills', ['edit']],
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
