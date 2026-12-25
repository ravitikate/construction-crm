<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('work_order_items') && ! Schema::hasColumn('work_order_items', 'tds_percent')) {
            Schema::table('work_order_items', function (Blueprint $table) {
                $table->decimal('tds_percent', 5, 2)->nullable()->after('gst_percent');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('work_order_items') && Schema::hasColumn('work_order_items', 'tds_percent')) {
            Schema::table('work_order_items', function (Blueprint $table) {
                $table->dropColumn('tds_percent');
            });
        }
    }
};
