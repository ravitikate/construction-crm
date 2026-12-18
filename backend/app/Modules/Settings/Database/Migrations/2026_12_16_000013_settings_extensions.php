<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // master_options: optional slug/meta per option (e.g. category → contractor)
        Schema::table('master_options', function (Blueprint $table) {
            $table->string('meta', 120)->nullable();
        });

        // Generic key-value settings store per group (notification channels, event toggles, provider keys…)
        Schema::create('setting_values', function (Blueprint $table) {
            $table->id();
            $table->string('group', 60)->index();
            $table->string('key', 120);
            $table->text('value')->nullable(); // json encoded
            $table->timestamps();
            $table->unique(['group', 'key']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('setting_values');
        Schema::table('master_options', function (Blueprint $table) {
            $table->dropColumn('meta');
        });
    }
};
