<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->foreignId('abstract_bill_id')->constrained()->cascadeOnDelete();
            $table->string('reference_number')->nullable();
            $table->date('payment_date');
            $table->decimal('amount', 16, 2)->default(0);
            $table->string('mode')->default('bank'); // bank | cheque | upi
            $table->string('utr')->nullable();
            $table->text('remarks')->nullable();
            $table->foreignId('recorded_by')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('payments');
    }
};
