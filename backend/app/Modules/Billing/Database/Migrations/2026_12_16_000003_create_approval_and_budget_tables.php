<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('approval_flows', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('subproject_id')->nullable()->constrained()->cascadeOnDelete();
            $table->timestamps();
            $table->unique(['project_id', 'subproject_id']);
        });

        Schema::create('approval_levels', function (Blueprint $table) {
            $table->id();
            $table->foreignId('approval_flow_id')->constrained()->cascadeOnDelete();
            $table->integer('level');
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->string('designation')->nullable();
            $table->integer('time_limit')->default(1);
            $table->string('time_unit')->default('days'); // hours | days
            $table->timestamps();
        });

        Schema::create('budgets', function (Blueprint $table) {
            $table->id();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('subproject_id')->constrained()->cascadeOnDelete();
            $table->string('title');
            $table->string('status')->default('draft'); // draft | validated
            $table->decimal('total_amount', 16, 2)->default(0);
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable();
            $table->timestamps();
        });

        Schema::create('budget_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('budget_id')->constrained()->cascadeOnDelete();
            $table->integer('sr_no')->default(1);
            $table->string('budget_head')->nullable();
            $table->string('wbs_code')->nullable();
            $table->text('description')->nullable();
            $table->string('unit')->nullable();
            $table->decimal('quantity', 14, 3)->default(1);
            $table->decimal('rate', 14, 2)->default(0);
            $table->decimal('amount', 16, 2)->default(0);
            $table->string('type')->nullable(); // Building | Development | Technical
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('budget_items');
        Schema::dropIfExists('budgets');
        Schema::dropIfExists('approval_levels');
        Schema::dropIfExists('approval_flows');
    }
};
