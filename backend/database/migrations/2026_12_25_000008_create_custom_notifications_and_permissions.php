<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('custom_notifications')) {
            Schema::create('custom_notifications', function (Blueprint $table) {
                $table->id();
                $table->string('title', 180);
                $table->text('body');
                $table->string('priority', 20)->default('info'); // info | warning | urgent
                $table->boolean('send_to_admin')->default(false);
                $table->json('role_ids')->nullable();
                $table->json('department_ids')->nullable();
                $table->json('designation_ids')->nullable();
                $table->unsignedInteger('recipients_count')->default(0);
                $table->foreignId('sent_by')->nullable()->constrained('users')->nullOnDelete();
                $table->timestamps();
            });
        }

        $permissions = [
            ['module' => 'custom_notifications', 'action' => 'view', 'label' => 'View Custom Notifications', 'description' => 'View custom notification history.'],
            ['module' => 'custom_notifications', 'action' => 'create', 'label' => 'Send Custom Notifications', 'description' => 'Compose and send custom notifications to Admin, Roles, Departments, or Designations.'],
            ['module' => 'custom_notifications', 'action' => 'delete', 'label' => 'Delete Custom Notifications', 'description' => 'Delete sent custom notification history records.'],
            ['module' => 'custom_notifications', 'action' => 'manage', 'label' => 'Manage Custom Notifications', 'description' => 'Full access to Custom Notifications.'],
        ];

        $now = now();
        $ids = [];
        foreach ($permissions as $permission) {
            DB::table('permissions')->updateOrInsert(
                ['module' => $permission['module'], 'action' => $permission['action']],
                [...$permission, 'created_at' => $now, 'updated_at' => $now]
            );
            $ids[] = DB::table('permissions')
                ->where('module', $permission['module'])
                ->where('action', $permission['action'])
                ->value('id');
        }

        $permManageId = DB::table('permissions')->where('module', 'permissions')->where('action', 'manage')->value('id');
        if ($permManageId) {
            foreach (DB::table('permission_role')->where('permission_id', $permManageId)->pluck('role_id') as $roleId) {
                foreach ($ids as $pid) {
                    if ($pid) {
                        DB::table('permission_role')->insertOrIgnore([
                            'role_id' => $roleId,
                            'permission_id' => $pid,
                        ]);
                    }
                }
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('custom_notifications');
        $permissionIds = DB::table('permissions')->where('module', 'custom_notifications')->pluck('id');
        DB::table('permission_role')->whereIn('permission_id', $permissionIds)->delete();
        DB::table('permissions')->whereIn('id', $permissionIds)->delete();
    }
};
