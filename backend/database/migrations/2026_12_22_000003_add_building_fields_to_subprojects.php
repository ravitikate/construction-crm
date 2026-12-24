<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('subprojects', function (Blueprint $table) {
            $table->unsignedBigInteger('building_type_id')->nullable()->index()->after('location');
            $table->unsignedBigInteger('construction_type_id')->nullable()->index()->after('building_type_id');
        });

        Schema::create('subproject_budget_heads', function (Blueprint $table) {
            $table->id();
            $table->foreignId('subproject_id')->constrained()->cascadeOnDelete();
            $table->unsignedBigInteger('budget_head_id')->index();
            $table->timestamps();
            $table->unique(['subproject_id', 'budget_head_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('subproject_budget_heads');
        Schema::table('subprojects', function (Blueprint $table) {
            $table->dropColumn(['building_type_id', 'construction_type_id']);
        });
    }
};
