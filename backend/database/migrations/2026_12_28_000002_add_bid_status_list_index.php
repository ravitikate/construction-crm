<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    private const INDEX = 'idx_bids_status_id';

    public function up(): void
    {
        if (! Schema::hasTable('bids')
            || ! Schema::hasColumn('bids', 'status')
            || Schema::hasIndex('bids', self::INDEX)) {
            return;
        }

        Schema::table('bids', function (Blueprint $table) {
            $table->index(['status', 'id'], self::INDEX);
        });
    }

    public function down(): void
    {
        if (! Schema::hasTable('bids') || ! Schema::hasIndex('bids', self::INDEX)) {
            return;
        }

        Schema::table('bids', function (Blueprint $table) {
            $table->dropIndex(self::INDEX);
        });
    }
};
