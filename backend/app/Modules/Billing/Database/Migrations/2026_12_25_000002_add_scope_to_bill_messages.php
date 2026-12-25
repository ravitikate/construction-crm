<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('bill_messages', 'scope')) {
            Schema::table('bill_messages', function (Blueprint $table) {
                $table->string('scope', 20)->default('abstract')->after('kind');
                $table->index(['abstract_bill_id', 'scope']);
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('bill_messages', 'scope')) {
            Schema::table('bill_messages', function (Blueprint $table) {
                $table->dropIndex(['abstract_bill_id', 'scope']);
                $table->dropColumn('scope');
            });
        }
    }
};
