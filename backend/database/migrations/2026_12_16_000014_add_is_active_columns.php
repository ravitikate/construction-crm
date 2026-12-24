<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Soft "disable" flags — entities in use cannot be deleted, they can be deactivated instead.
        foreach (['projects', 'subprojects', 'clients', 'vendors'] as $t) {
            Schema::table($t, function (Blueprint $table) {
                $table->boolean('is_active')->default(true);
            });
        }
    }

    public function down(): void
    {
        foreach (['projects', 'subprojects', 'clients', 'vendors'] as $t) {
            Schema::table($t, function (Blueprint $table) {
                $table->dropColumn('is_active');
            });
        }
    }
};
