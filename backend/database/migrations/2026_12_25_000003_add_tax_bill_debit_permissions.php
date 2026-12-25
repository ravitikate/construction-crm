<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;

return new class extends Migration
{
    public function up(): void
    {
        $permissions = [
            [
                'module' => 'tax_bills',
                'action' => 'debit_create',
                'label' => 'Add Debit',
                'description' => 'Create / add debit details on a tax bill.',
            ],
            [
                'module' => 'tax_bills',
                'action' => 'debit_edit',
                'label' => 'Edit Debit',
                'description' => 'Edit existing debit details on a tax bill.',
            ],
            [
                'module' => 'tax_bills',
                'action' => 'debit_delete',
                'label' => 'Delete Debit',
                'description' => 'Delete debit details from a tax bill and recalculate net payable.',
            ],
        ];

        $now = now();
        foreach ($permissions as $permission) {
            DB::table('permissions')->updateOrInsert(
                ['module' => $permission['module'], 'action' => $permission['action']],
                [...$permission, 'created_at' => $now, 'updated_at' => $now]
            );
        }
    }

    public function down(): void
    {
        $permissionIds = DB::table('permissions')
            ->where('module', 'tax_bills')
            ->whereIn('action', ['debit_create', 'debit_edit', 'debit_delete'])
            ->pluck('id');

        DB::table('permission_role')->whereIn('permission_id', $permissionIds)->delete();
        DB::table('permissions')->whereIn('id', $permissionIds)->delete();
    }
};
