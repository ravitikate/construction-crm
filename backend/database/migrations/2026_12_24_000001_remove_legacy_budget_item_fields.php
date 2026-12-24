<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('budget_items')) {
            if (Schema::hasColumn('budget_items', 'tds_percent')) {
                try {
                    Schema::table('budget_items', fn (Blueprint $table) => $table->dropIndex('idx_bw_bi_tds'));
                } catch (\Throwable $e) {
                }
            }

            Schema::table('budget_items', function (Blueprint $table) {
                foreach (['description', 'unit', 'quantity', 'rate', 'tds_percent'] as $column) {
                    if (Schema::hasColumn('budget_items', $column)) {
                        $table->dropColumn($column);
                    }
                }
            });
        }
    }

    public function down(): void
    {
        if (! Schema::hasTable('budget_items')) {
            return;
        }

        Schema::table('budget_items', function (Blueprint $table) {
            if (! Schema::hasColumn('budget_items', 'description')) {
                $table->text('description')->nullable();
            }
            if (! Schema::hasColumn('budget_items', 'unit')) {
                $table->string('unit')->nullable();
            }
            if (! Schema::hasColumn('budget_items', 'quantity')) {
                $table->decimal('quantity', 14, 3)->default(1);
            }
            if (! Schema::hasColumn('budget_items', 'rate')) {
                $table->decimal('rate', 14, 2)->default(0);
            }
            if (! Schema::hasColumn('budget_items', 'tds_percent')) {
                $table->decimal('tds_percent', 5, 2)->nullable();
            }
        });
    }
};
