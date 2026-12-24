<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Round 4 — dynamic email templates. One row per event; the NotificationService
 * picks the template automatically based on the bill status / event
 * (abstract received, approved → next approver, fully approved → accounts,
 * rejected, paid, partly paid, tax invoice received, pending reminder).
 * Bodies support {{placeholders}} — see EmailTemplate::PLACEHOLDERS.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('email_templates', function (Blueprint $table) {
            $table->id();
            $table->string('event_key')->unique();
            $table->string('label');
            $table->string('subject');
            $table->text('body');
            $table->boolean('is_active')->default(true);
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('email_templates');
    }
};
