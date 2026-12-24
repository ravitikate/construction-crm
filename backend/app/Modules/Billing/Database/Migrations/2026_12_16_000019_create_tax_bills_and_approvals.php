<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('tax_bills', function (Blueprint $table) {
            $table->id();
            $table->foreignId('abstract_bill_id')->unique()->constrained('abstract_bills')->cascadeOnDelete();
            $table->string('bill_number')->unique();
            $table->string('invoice_number');
            $table->date('invoice_date')->nullable();
            $table->decimal('taxable_amount', 16, 2)->default(0);
            $table->decimal('gst_amount', 16, 2)->default(0);
            $table->decimal('total_amount', 16, 2)->default(0);
            $table->string('status')->default('in_approval'); // in_approval | approved | rejected
            $table->unsignedInteger('current_level')->nullable();
            $table->foreignId('submitted_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamps();
        });
        Schema::create('tax_bill_approvals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('tax_bill_id')->constrained('tax_bills')->cascadeOnDelete();
            $table->unsignedInteger('level');
            $table->foreignId('approver_id')->constrained('users')->cascadeOnDelete();
            $table->string('status')->default('pending'); // pending | approved | rejected | skipped
            $table->text('remarks')->nullable();
            $table->timestamp('acted_at')->nullable();
            $table->timestamps();
            $table->unique(['tax_bill_id', 'level']);
        });
    }
    public function down(): void
    {
        Schema::dropIfExists('tax_bill_approvals');
        Schema::dropIfExists('tax_bills');
    }
};
