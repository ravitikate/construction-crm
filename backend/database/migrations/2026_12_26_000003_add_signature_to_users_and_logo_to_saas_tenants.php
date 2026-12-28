<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasColumn('users', 'signature_path')) {
            Schema::table('users', function (Blueprint $table) {
                $table->string('signature_path', 255)->nullable()->after('phone');
            });
        }

        if (Schema::hasTable('saas_tenants') && ! Schema::hasColumn('saas_tenants', 'logo_path')) {
            Schema::table('saas_tenants', function (Blueprint $table) {
                $table->string('logo_path', 255)->nullable()->after('company_name');
            });
        }
    }

    public function down(): void
    {
        if (Schema::hasColumn('users', 'signature_path')) {
            Schema::table('users', function (Blueprint $table) {
                $table->dropColumn('signature_path');
            });
        }

        if (Schema::hasTable('saas_tenants') && Schema::hasColumn('saas_tenants', 'logo_path')) {
            Schema::table('saas_tenants', function (Blueprint $table) {
                $table->dropColumn('logo_path');
            });
        }
    }
};
