<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('work_orders', function (Blueprint $table) {
            $table->id();
            $table->string('order_number')->unique();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('subproject_id')->constrained()->cascadeOnDelete();
            $table->foreignId('billing_company_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('vendor_id')->constrained()->cascadeOnDelete();
            $table->string('category')->default('contractor'); // contractor | consultant
            $table->string('category_type')->default('material_labour'); // material | labour | material_labour
            $table->string('reference_number')->nullable();
            $table->date('order_date');
            $table->date('expected_date')->nullable();
            $table->decimal('min_billing_limit', 16, 2)->default(0);
            $table->string('billing_cycle')->nullable(); // e.g. Monthly / 30 days
            $table->string('payment_duration')->nullable(); // e.g. 45 days
            $table->decimal('retention_percent', 5, 2)->default(0);
            $table->decimal('total_amount', 16, 2)->default(0);
            $table->string('status')->default('draft'); // draft | validated
            $table->foreignId('created_by')->nullable();
            $table->timestamps();
        });

        Schema::create('work_order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('work_order_id')->constrained()->cascadeOnDelete();
            $table->integer('sr_no')->default(1);
            $table->string('wbs_code')->nullable();
            $table->text('description');
            $table->string('unit')->nullable();
            $table->decimal('quantity', 14, 3)->default(0);
            $table->decimal('rate', 14, 2)->default(0);
            $table->decimal('amount', 16, 2)->default(0);
            $table->decimal('retention_percent', 5, 2)->default(0);
            $table->decimal('gst_percent', 5, 2)->default(0);
            $table->decimal('executed_qty', 14, 3)->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('work_order_items');
        Schema::dropIfExists('work_orders');
    }
};
