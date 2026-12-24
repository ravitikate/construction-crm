<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // WBS codes of a tower. The code itself is the hierarchy: PL0001-Bldg-1.1 sits under PL0001-Bldg-1.
        Schema::create('wbs_codes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('subproject_id')->constrained()->cascadeOnDelete();
            $table->string('code', 100);
            $table->foreignId('budget_head_id')->nullable()->constrained('master_options')->restrictOnDelete(); // top-level codes
            $table->text('description')->nullable(); // codes below them
            $table->timestamps();
            $table->unique(['subproject_id', 'code']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('wbs_codes');
    }
};
