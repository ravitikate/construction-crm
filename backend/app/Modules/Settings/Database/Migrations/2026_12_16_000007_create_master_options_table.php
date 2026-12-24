<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // Settings-managed dropdown masters: location | unit | gst_rate | retention_rate
        Schema::create('master_options', function (Blueprint $table) {
            $table->id();
            $table->string('type', 30);
            $table->string('label');
            $table->decimal('value', 8, 2)->nullable(); // % for gst/retention
            $table->boolean('is_active')->default(true);
            $table->integer('sort_order')->default(0);
            $table->timestamps();
            $table->unique(['type', 'label']);
            $table->index(['type', 'is_active']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('master_options');
    }
};
