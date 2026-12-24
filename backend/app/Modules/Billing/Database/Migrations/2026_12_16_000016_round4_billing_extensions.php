<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Round 4 — billing extensions:
 *  - payments: payment_type (full | partial) + gateway columns (gateway
 *    integration is a later step; payments are marked manually for now)
 *  - abstract_approvals: last_reminder_at (pending-reminder auto emails)
 *  - instance_debits: one-time debits that auto-attach to the NEXT bill
 *    of the same work order / vendor
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('payments', function (Blueprint $table) {
            $table->string('payment_type')->default('partial')->after('amount'); // full | partial
            $table->string('gateway')->nullable()->after('mode');                // manual | razorpay | …
            $table->string('gateway_reference')->nullable()->after('gateway');
            $table->string('gateway_status')->nullable()->after('gateway_reference');
        });

        Schema::table('abstract_approvals', function (Blueprint $table) {
            $table->timestamp('last_reminder_at')->nullable()->after('due_at');
        });

        Schema::create('instance_debits', function (Blueprint $table) {
            $table->id();
            $table->foreignId('vendor_id')->constrained()->cascadeOnDelete();
            $table->foreignId('work_order_id')->nullable()->constrained()->cascadeOnDelete();
            $table->string('head');
            $table->decimal('amount', 16, 2)->default(0);
            $table->text('reason')->nullable();
            $table->foreignId('assigned_user_id')->constrained('users')->cascadeOnDelete();
            $table->foreignId('created_by')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('applied_bill_id')->nullable()->constrained('abstract_bills')->nullOnDelete();
            $table->string('status')->default('pending'); // pending | applied | cancelled
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('instance_debits');
        Schema::table('abstract_approvals', function (Blueprint $table) {
            $table->dropColumn('last_reminder_at');
        });
        Schema::table('payments', function (Blueprint $table) {
            $table->dropColumn(['payment_type', 'gateway', 'gateway_reference', 'gateway_status']);
        });
    }
};
