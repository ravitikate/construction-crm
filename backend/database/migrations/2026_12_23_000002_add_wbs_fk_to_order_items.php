<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Link work_order_items and purchase_order_items directly to wbs_codes.id
 * via indexed nullable foreign keys while keeping legacy wbs_code text columns.
 */
return new class extends Migration
{
    public function up(): void
    {
        foreach (['work_order_items' => 'idx_woi_wbs_code_id', 'purchase_order_items' => 'idx_poi_wbs_code_id'] as $table => $idxName) {
            if (! Schema::hasTable($table) || Schema::hasColumn($table, 'wbs_code_id')) {
                continue;
            }
            Schema::table($table, function (Blueprint $t) use ($idxName) {
                $t->unsignedBigInteger('wbs_code_id')->nullable()->after('wbs_code');
                $t->index('wbs_code_id', $idxName);
                if (Schema::hasTable('wbs_codes')) {
                    $t->foreign('wbs_code_id')->references('id')->on('wbs_codes')->nullOnDelete();
                }
            });
        }
    }

    public function down(): void
    {
        foreach (['work_order_items', 'purchase_order_items'] as $table) {
            if (Schema::hasTable($table) && Schema::hasColumn($table, 'wbs_code_id')) {
                Schema::table($table, function (Blueprint $t) {
                    $t->dropForeign(['wbs_code_id']);
                    $t->dropColumn('wbs_code_id');
                });
            }
        }
    }
};
