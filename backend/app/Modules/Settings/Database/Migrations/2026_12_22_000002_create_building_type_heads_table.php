<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('building_type_heads', function (Blueprint $table) {
            $table->id();
            $table->foreignId('building_type_id')->constrained('master_options')->cascadeOnDelete();
            $table->foreignId('budget_head_id')->constrained('master_options')->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['building_type_id', 'budget_head_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('building_type_heads');
    }
};
