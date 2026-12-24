<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $permissions = [
            ['module' => 'bills', 'action' => 'approve_abstract', 'label' => 'Approve Abstract', 'description' => 'Approve an abstract at its assigned approval level.'],
            ['module' => 'bills', 'action' => 'reject_abstract', 'label' => 'Reject Abstract', 'description' => 'Reject an abstract at its assigned approval level.'],
            ['module' => 'bills', 'action' => 'observe', 'label' => 'Observation', 'description' => 'View and post observations and messages on abstracts and Bills.'],
            ['module' => 'tax_bills', 'action' => 'approve', 'label' => 'Approve Tax Bill', 'description' => 'Approve a submitted tax Bill at its assigned approval level.'],
            ['module' => 'tax_bills', 'action' => 'reject', 'label' => 'Reject Tax Bill', 'description' => 'Reject a submitted tax Bill at its assigned approval level.'],
        ];

        $permissionIds = [];
        foreach ($permissions as $permission) {
            DB::table('permissions')->updateOrInsert(
                ['module' => $permission['module'], 'action' => $permission['action']],
                [...$permission, 'created_at' => now(), 'updated_at' => now()]
            );
            $permissionIds["{$permission['module']}.{$permission['action']}"] = DB::table('permissions')
                ->where('module', $permission['module'])
                ->where('action', $permission['action'])
                ->value('id');
        }

        $legacyApproveId = DB::table('permissions')->where(['module' => 'bills', 'action' => 'approve'])->value('id');
        if ($legacyApproveId) {
            $approverRoleIds = DB::table('permission_role')->where('permission_id', $legacyApproveId)->pluck('role_id');
            foreach ($approverRoleIds as $roleId) {
                foreach (['bills.approve_abstract', 'bills.reject_abstract', 'tax_bills.approve', 'tax_bills.reject'] as $key) {
                    DB::table('permission_role')->insertOrIgnore([
                        'role_id' => $roleId,
                        'permission_id' => $permissionIds[$key],
                    ]);
                }
            }
        }

        $viewPermissionId = DB::table('permissions')->where(['module' => 'bills', 'action' => 'view'])->value('id');
        if ($viewPermissionId) {
            $viewerRoleIds = DB::table('permission_role')->where('permission_id', $viewPermissionId)->pluck('role_id');
            foreach ($viewerRoleIds as $roleId) {
                DB::table('permission_role')->insertOrIgnore([
                    'role_id' => $roleId,
                    'permission_id' => $permissionIds['bills.observe'],
                ]);
            }
        }

        if ($legacyApproveId) {
            DB::table('permission_role')->where('permission_id', $legacyApproveId)->delete();
            DB::table('permissions')->where('id', $legacyApproveId)->delete();
        }
    }

    public function down(): void
    {
        $permissionIds = DB::table('permissions')
            ->where(fn ($query) => $query
                ->where(fn ($bills) => $bills->where('module', 'bills')->whereIn('action', ['approve_abstract', 'reject_abstract', 'observe']))
                ->orWhere(fn ($taxBills) => $taxBills->where('module', 'tax_bills')->whereIn('action', ['approve', 'reject'])))
            ->pluck('id');
        $roleIds = DB::table('permission_role')
            ->whereIn('permission_id', $permissionIds)
            ->distinct()
            ->pluck('role_id');

        DB::table('permissions')->updateOrInsert(
            ['module' => 'bills', 'action' => 'approve'],
            ['label' => 'Approve Abstract Bills', 'description' => 'Approve or reject abstracts.', 'created_at' => now(), 'updated_at' => now()]
        );
        $legacyApproveId = DB::table('permissions')->where(['module' => 'bills', 'action' => 'approve'])->value('id');
        foreach ($roleIds as $roleId) {
            DB::table('permission_role')->insertOrIgnore([
                'role_id' => $roleId,
                'permission_id' => $legacyApproveId,
            ]);
        }

        DB::table('permission_role')->whereIn('permission_id', $permissionIds)->delete();
        DB::table('permissions')->whereIn('id', $permissionIds)->delete();
    }
};
