<?php

namespace App\Modules\Settings\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Settings\Models\EmailTemplate;
use App\Services\ActivityLogger;
use Illuminate\Http\Request;

/**
 * Settings → Email Templates. Dynamic templates chosen automatically by the
 * NotificationService from the bill status (abstract received, approved →
 * next approver, fully approved → accounts, rejected, paid, partly paid,
 * tax invoice received, pending reminder, observation).
 */
class EmailTemplateController extends Controller
{
    /** GET /settings/email-templates */
    public function index()
    {
        $this->ensureSeeded();

        return response()->json([
            'templates' => EmailTemplate::orderBy('id')->get(),
            'placeholders' => EmailTemplate::PLACEHOLDERS,
        ]);
    }

    /** PUT /settings/email-templates/{template} */
    public function update(Request $request, EmailTemplate $template)
    {
        $data = $request->validate([
            'subject' => 'required|string|max:255',
            'body' => 'required|string|max:20000',
            'is_active' => 'nullable|boolean',
        ]);

        $template->update($data);
        ActivityLogger::log('settings.email_template_updated', "Email template '{$template->label}' updated", $template);

        return response()->json(['template' => $template->fresh(), 'message' => 'Template saved']);
    }

    /** POST /settings/email-templates/{template}/reset — restore the shipped default. */
    public function reset(EmailTemplate $template)
    {
        $default = collect(EmailTemplate::DEFAULTS)->firstWhere('event_key', $template->event_key);
        if (! $default) {
            return response()->json(['message' => 'No default template for this event.'], 422);
        }

        $template->update([
            'subject' => $default['subject'],
            'body' => $default['body'],
            'is_active' => true,
        ]);
        ActivityLogger::log('settings.email_template_reset', "Email template '{$template->label}' reset to default", $template);

        return response()->json(['template' => $template->fresh(), 'message' => 'Template reset to default']);
    }

    private function ensureSeeded(): void
    {
        if (EmailTemplate::count() > 0) {
            return;
        }
        foreach (EmailTemplate::DEFAULTS as $row) {
            EmailTemplate::create($row);
        }
    }
}
