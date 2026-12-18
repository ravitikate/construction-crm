<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        // ── Debit note: full detail form (matches the Debit Details popup) ──
        Schema::table('debit_notes', function (Blueprint $table) {
            $table->decimal('hold_bill_amount', 16, 2)->default(0);
            $table->decimal('advance_recovery', 16, 2)->default(0);
            $table->decimal('safety_debit', 16, 2)->default(0);
            $table->decimal('quality_debit', 16, 2)->default(0);
            $table->decimal('housekeeping', 16, 2)->default(0);
            $table->decimal('poor_performance', 16, 2)->default(0);
            $table->string('stage_description', 255)->nullable();
            $table->string('bill_description', 255)->nullable();
        });

        // Custom debit heads added from Settings → Debit Heads
        Schema::create('debit_note_lines', function (Blueprint $table) {
            $table->id();
            $table->foreignId('debit_note_id')->constrained()->cascadeOnDelete();
            $table->string('head');
            $table->decimal('amount', 16, 2)->default(0);
            $table->timestamps();
        });

        // Hold / release-hold items on a bill
        Schema::create('bill_holds', function (Blueprint $table) {
            $table->id();
            $table->foreignId('abstract_bill_id')->constrained()->cascadeOnDelete();
            $table->decimal('amount', 16, 2)->default(0);
            $table->string('reason')->nullable();
            $table->dateTime('released_at')->nullable();
            $table->foreignId('created_by')->nullable();
            $table->foreignId('released_by')->nullable();
            $table->timestamps();
        });

        // Observations on a bill (chat thread: message | observation)
        Schema::table('bill_messages', function (Blueprint $table) {
            $table->string('kind', 20)->default('message'); // message | observation
        });
    }

    public function down(): void
    {
        Schema::table('bill_messages', function (Blueprint $table) {
            $table->dropColumn('kind');
        });
        Schema::dropIfExists('bill_holds');
        Schema::dropIfExists('debit_note_lines');
        Schema::table('debit_notes', function (Blueprint $table) {
            $table->dropColumn([
                'hold_bill_amount', 'advance_recovery', 'safety_debit', 'quality_debit',
                'housekeeping', 'poor_performance', 'stage_description', 'bill_description',
            ]);
        });
    }
};
