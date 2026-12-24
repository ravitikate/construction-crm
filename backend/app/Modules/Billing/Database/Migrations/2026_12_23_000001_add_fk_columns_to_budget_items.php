<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Link budget_items directly to master_options (budget_head_id) and
 * wbs_codes (wbs_code_id) with nullable indexed foreign keys while
 * keeping legacy text columns intact for Excel imports & existing rows.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('budget_items', function (Blueprint $table) {
            if (! Schema::hasColumn('budget_items', 'budget_head_id')) {
                $table->unsignedBigInteger('budget_head_id')->nullable()->after('budget_head');
                $table->index('budget_head_id', 'idx_bi_budget_head_id');
                if (Schema::hasTable('master_options')) {
                    $table->foreign('budget_head_id')->references('id')->on('master_options')->nullOnDelete();
                }
            }
            if (! Schema::hasColumn('budget_items', 'wbs_code_id')) {
                $table->unsignedBigInteger('wbs_code_id')->nullable()->after('wbs_code');
                $table->index('wbs_code_id', 'idx_bi_wbs_code_id');
                if (Schema::hasTable('wbs_codes')) {
                    $table->foreign('wbs_code_id')->references('id')->on('wbs_codes')->nullOnDelete();
                }
            }
        });
    }

    public function down(): void
    {
        Schema::table('budget_items', function (Blueprint $table) {
            if (Schema::hasColumn('budget_items', 'wbs_code_id')) {
                $table->dropForeign(['wbs_code_id']);
                $table->dropColumn('wbs_code_id');
            }
            if (Schema::hasColumn('budget_items', 'budget_head_id')) {
                $table->dropForeign(['budget_head_id']);
                $table->dropColumn('budget_head_id');
            }
        });
    }
};
