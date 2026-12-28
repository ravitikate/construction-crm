<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        try {
            Schema::table('master_options', function (Blueprint $table) {
                $table->dropUnique('master_options_type_label_unique');
            });
        } catch (\Throwable $e) {
            // already dropped
        }

        try {
            Schema::table('master_options', function (Blueprint $table) {
                $table->unique(['tenant_id', 'type', 'label'], 'master_options_tenant_type_label_unique');
            });
        } catch (\Throwable $e) {
            // already exists
        }
    }

    public function down(): void
    {
        try {
            Schema::table('master_options', function (Blueprint $table) {
                $table->dropUnique('master_options_tenant_type_label_unique');
            });
        } catch (\Throwable $e) {
        }

        try {
            Schema::table('master_options', function (Blueprint $table) {
                $table->unique(['type', 'label'], 'master_options_type_label_unique');
            });
        } catch (\Throwable $e) {
        }
    }
};
