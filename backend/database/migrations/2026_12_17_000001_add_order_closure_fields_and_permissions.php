<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('work_orders')) {
            Schema::table('work_orders', function (Blueprint $table) {
                $table->timestamp('closed_at')->nullable();
                $table->foreignId('closed_by')->nullable()->constrained('users')->nullOnDelete();
            });
        }

        if (Schema::hasTable('purchase_orders')) {
            Schema::table('purchase_orders', function (Blueprint $table) {
                $table->timestamp('closed_at')->nullable();
                $table->foreignId('closed_by')->nullable()->constrained('users')->nullOnDelete();
            });
        }

        if (Schema::hasTable('purchase_order_items')) {
            Schema::table('purchase_order_items', function (Blueprint $table) {
                $table->decimal('used_quantity', 14, 3)->nullable();
            });
        }

        foreach ([
            ['work_orders', 'close', 'Close Work Orders', 'Close approved work orders and release unused WBS commitment.'],
            ['purchase_orders', 'close', 'Close Purchase Orders', 'Close approved purchase orders and release unused WBS commitment.'],
        ] as [$module, $action, $label, $description]) {
            DB::table('permissions')->updateOrInsert(
                ['module' => $module, 'action' => $action],
                ['label' => $label, 'description' => $description, 'created_at' => now(), 'updated_at' => now()]
            );
        }
    }

    public function down(): void
    {
        DB::table('permissions')
            ->whereIn('module', ['work_orders', 'purchase_orders'])
            ->where('action', 'close')
            ->delete();

        if (Schema::hasTable('purchase_order_items')) {
            Schema::table('purchase_order_items', function (Blueprint $table) {
                $table->dropColumn('used_quantity');
            });
        }

        if (Schema::hasTable('purchase_orders')) {
            Schema::table('purchase_orders', function (Blueprint $table) {
                $table->dropConstrainedForeignId('closed_by');
                $table->dropColumn('closed_at');
            });
        }

        if (Schema::hasTable('work_orders')) {
            Schema::table('work_orders', function (Blueprint $table) {
                $table->dropConstrainedForeignId('closed_by');
                $table->dropColumn('closed_at');
            });
        }
    }
};
