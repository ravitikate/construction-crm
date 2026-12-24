<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('projects', function (Blueprint $table) {
            $table->unsignedBigInteger('building_type_id')->nullable()->index()->after('location_id');
            $table->unsignedBigInteger('construction_type_id')->nullable()->index()->after('building_type_id');
        });

        Schema::create('project_budget_heads', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('budget_head_id')->index();
            $table->timestamps();
            $table->unique(['project_id', 'budget_head_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('project_budget_heads');
        Schema::table('projects', function (Blueprint $table) {
            $table->dropColumn(['building_type_id', 'construction_type_id']);
        });
    }
};
