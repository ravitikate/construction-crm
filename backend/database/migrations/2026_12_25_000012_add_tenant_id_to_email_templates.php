<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('email_templates')) {
            return;
        }

        if (! Schema::hasColumn('email_templates', 'tenant_id')) {
            Schema::table('email_templates', function (Blueprint $table) {
                $table->foreignId('tenant_id')->nullable()->after('id')->constrained('saas_tenants')->nullOnDelete();
            });
        }

        $primaryId = DB::table('saas_tenants')->orderBy('id')->value('id') ?: 1;
        DB::table('email_templates')->whereNull('tenant_id')->update(['tenant_id' => $primaryId]);

        // Replace single event_key unique index with composite (tenant_id, event_key) so each company can have its own templates
        try {
            Schema::table('email_templates', function (Blueprint $table) {
                $table->dropUnique(['event_key']);
            });
        } catch (\Throwable) {
            // index may already be dropped
        }

        try {
            Schema::table('email_templates', function (Blueprint $table) {
                $table->unique(['tenant_id', 'event_key'], 'email_templates_tenant_event_unique');
            });
        } catch (\Throwable) {
            // index may already exist
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('email_templates') && Schema::hasColumn('email_templates', 'tenant_id')) {
            try {
                Schema::table('email_templates', function (Blueprint $table) {
                    $table->dropUnique('email_templates_tenant_event_unique');
                });
            } catch (\Throwable) {
            }
            Schema::table('email_templates', function (Blueprint $table) {
                $table->dropConstrainedForeignId('tenant_id');
            });
        }
    }
};
