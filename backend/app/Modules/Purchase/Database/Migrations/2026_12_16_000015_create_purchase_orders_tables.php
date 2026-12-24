<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('purchase_orders', function (Blueprint $table) {
            $table->id();
            $table->string('order_number')->unique();
            $table->foreignId('project_id')->constrained()->cascadeOnDelete();
            $table->foreignId('subproject_id')->constrained()->cascadeOnDelete();
            $table->foreignId('billing_company_id')->nullable()->constrained()->nullOnDelete();
            $table->foreignId('vendor_id')->constrained()->cascadeOnDelete();
            $table->string('category')->default('material'); // material | service | works
            $table->string('category_type')->default('material');
            $table->string('reference_number')->nullable();
            $table->date('order_date');
            $table->date('expected_date')->nullable();
            $table->decimal('min_billing_limit', 16, 2)->default(0);
            $table->string('billing_cycle')->nullable();
            $table->string('payment_duration')->nullable();
            $table->decimal('retention_percent', 5, 2)->default(0);
            $table->decimal('total_amount', 16, 2)->default(0);
            $table->string('status')->default('draft'); // draft | validated | cancelled
            $table->text('notes')->nullable();
            $table->foreignId('created_by')->nullable();
            $table->timestamps();
        });

        Schema::create('purchase_order_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('purchase_order_id')->constrained()->cascadeOnDelete();
            $table->integer('sr_no')->default(1);
            $table->string('wbs_code')->nullable();
            $table->text('description');
            $table->string('unit')->nullable();
            $table->decimal('quantity', 14, 3)->default(0);
            $table->decimal('rate', 14, 2)->default(0);
            $table->decimal('amount', 16, 2)->default(0);
            $table->decimal('retention_percent', 5, 2)->default(0);
            $table->decimal('gst_percent', 5, 2)->default(0);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('purchase_order_items');
        Schema::dropIfExists('purchase_orders');
    }
};
