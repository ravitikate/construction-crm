<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('abstract_bills', function (Blueprint $table) {
            $table->id();
            $table->string('abstract_number')->unique();
            $table->foreignId('work_order_id')->constrained()->cascadeOnDelete();
            $table->integer('ra_no')->default(1);
            $table->date('bill_date');
            $table->string('status')->default('draft'); // draft | in_approval | approved | rejected
            $table->integer('current_level')->default(0);
            $table->decimal('total_amount', 16, 2)->default(0);   // certified / taxable
            $table->decimal('gst_amount', 16, 2)->default(0);
            $table->decimal('gross_amount', 16, 2)->default(0);
            $table->decimal('advance_recovery', 16, 2)->default(0);
            $table->decimal('retention_amount', 16, 2)->default(0);
            $table->decimal('hold_amount', 16, 2)->default(0);
            $table->decimal('debit_amount', 16, 2)->default(0);
            $table->decimal('net_payable', 16, 2)->default(0);
            $table->text('remarks')->nullable();
            $table->foreignId('submitted_by')->nullable();
            $table->timestamp('submitted_at')->nullable();
            $table->timestamps();
        });

        Schema::create('abstract_bill_items', function (Blueprint $table) {
            $table->id();
            $table->foreignId('abstract_bill_id')->constrained()->cascadeOnDelete();
            $table->foreignId('work_order_item_id')->constrained()->cascadeOnDelete();
            $table->decimal('prev_qty', 14, 3)->default(0);
            $table->decimal('qty', 14, 3)->default(0);
            $table->decimal('rate', 14, 2)->default(0);
            $table->decimal('amount', 16, 2)->default(0);
            $table->decimal('gst_percent', 5, 2)->default(0);
            $table->decimal('gst_amount', 16, 2)->default(0);
            $table->decimal('retention_percent', 5, 2)->default(0);
            $table->decimal('retention_amount', 16, 2)->default(0);
            $table->decimal('total', 16, 2)->default(0);
            $table->timestamps();
        });

        Schema::create('abstract_approvals', function (Blueprint $table) {
            $table->id();
            $table->foreignId('abstract_bill_id')->constrained()->cascadeOnDelete();
            $table->integer('level');
            $table->foreignId('approver_id')->constrained('users')->cascadeOnDelete();
            $table->string('status')->default('pending'); // pending | approved | rejected
            $table->text('remarks')->nullable();
            $table->dateTime('due_at')->nullable();
            $table->dateTime('acted_at')->nullable();
            $table->timestamps();
        });

        Schema::create('debit_notes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('abstract_bill_id')->constrained()->cascadeOnDelete();
            $table->string('reason')->nullable();
            $table->decimal('steel', 16, 2)->default(0);
            $table->decimal('cement', 16, 2)->default(0);
            $table->decimal('electricity', 16, 2)->default(0);
            $table->decimal('other', 16, 2)->default(0);
            $table->decimal('total', 16, 2)->default(0);
            $table->foreignId('created_by')->nullable();
            $table->timestamps();
        });

        Schema::create('invoices', function (Blueprint $table) {
            $table->id();
            $table->foreignId('abstract_bill_id')->constrained()->cascadeOnDelete();
            $table->string('invoice_number');
            $table->date('invoice_date');
            $table->decimal('taxable_amount', 16, 2)->default(0);
            $table->decimal('gst_amount', 16, 2)->default(0);
            $table->decimal('total_amount', 16, 2)->default(0);
            $table->string('file_path')->nullable();
            $table->string('status')->default('submitted'); // submitted | verified | rejected
            $table->text('remarks')->nullable();
            $table->foreignId('submitted_by')->nullable();
            $table->timestamps();
        });

        Schema::create('bill_messages', function (Blueprint $table) {
            $table->id();
            $table->foreignId('abstract_bill_id')->constrained()->cascadeOnDelete();
            $table->foreignId('sender_id')->constrained('users')->cascadeOnDelete();
            $table->text('body');
            $table->timestamps();
        });

        Schema::create('bill_events', function (Blueprint $table) {
            $table->id();
            $table->foreignId('abstract_bill_id')->constrained()->cascadeOnDelete();
            $table->string('action');
            $table->string('description');
            $table->foreignId('actor_id')->nullable();
            $table->timestamps();
        });

        Schema::create('notification_logs', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->nullable();
            $table->string('channel'); // email | sms | whatsapp
            $table->string('to_address');
            $table->string('subject')->nullable();
            $table->text('body');
            $table->string('status')->default('sent');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('notification_logs');
        Schema::dropIfExists('bill_events');
        Schema::dropIfExists('bill_messages');
        Schema::dropIfExists('invoices');
        Schema::dropIfExists('debit_notes');
        Schema::dropIfExists('abstract_approvals');
        Schema::dropIfExists('abstract_bill_items');
        Schema::dropIfExists('abstract_bills');
    }
};
