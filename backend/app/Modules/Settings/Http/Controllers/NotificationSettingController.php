<?php

namespace App\Modules\Settings\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Settings\Services\SettingsStore;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Mail;

/**
 * Settings → Notification Settings.
 * Configure SMS / Email / WhatsApp / Push channels and which events send on
 * which channel. The NotificationService (billing) reads this config for
 * every activity.
 */
class NotificationSettingController extends Controller
{
    /** GET /settings/notifications */
    public function show()
    {
        $mail = SettingsStore::mail();
        $mail['password'] = $mail['password'] ? '********' : '';
        return response()->json(['notification' => SettingsStore::notifications(), 'mail' => $mail, 'debit_stage' => SettingsStore::debitStage()]);
    }

    /** PUT /settings/notifications */
    public function update(Request $request)
    {
        $data = $request->validate([
            'channels' => 'nullable|array',
            'events' => 'nullable|array',
            'mail' => 'nullable|array',
            'mail.driver' => 'nullable|in:smtp,log,array',
            'mail.host' => 'nullable|string|max:255',
            'mail.port' => 'nullable|integer|between:1,65535',
            'mail.username' => 'nullable|string|max:255',
            'mail.password' => 'nullable|string|max:1000',
            'mail.encryption' => 'nullable|in:tls,ssl,none',
            'mail.from_address' => 'nullable|email|max:255',
            'mail.from_name' => 'nullable|string|max:255',
            'debit_stage' => 'nullable|in:abstract,invoice,both',
        ]);

        $cfg = SettingsStore::notifications();
        foreach ($data['channels'] ?? [] as $ch => $vals) {
            if (! isset($cfg['channels'][$ch]) || ! is_array($vals)) {
                continue;
            }
            foreach ($vals as $k => $v) {
                $cfg['channels'][$ch][$k] = is_bool($v) ? $v : (is_numeric($v) ? $v : strip_tags((string) $v));
            }
        }
        foreach ($data['events'] ?? [] as $ev => $vals) {
            if (! is_array($vals)) {
                continue;
            }
            foreach ($vals as $ch => $v) {
                if (! in_array($ch, ['email', 'sms', 'whatsapp', 'push'], true)) {
                    continue;
                }
                $cfg['events'][$ev][$ch] = (bool) $v;
            }
        }

        SettingsStore::put('notifications', 'config', $cfg);
        if (isset($data['mail'])) {
            $mail = SettingsStore::mail();
            foreach ($data['mail'] as $k => $v) {
                if ($k === 'password' && $v === '********') continue;
                $mail[$k] = $v;
            }
            SettingsStore::put('mail', 'config', $mail);
        }
        if (isset($data['debit_stage'])) SettingsStore::put('billing', 'debit_stage', $data['debit_stage']);
        $safeMail = SettingsStore::mail(); $safeMail['password'] = $safeMail['password'] ? '********' : '';
        return response()->json(['notification' => $cfg, 'mail' => $safeMail, 'debit_stage' => SettingsStore::debitStage(), 'message' => 'Notification settings saved']);
    }

    /** POST /settings/notifications/test — send a test email to the current user. */
    public function test(Request $request)
    {
        $user = $request->user();
        $cfg = SettingsStore::notifications();
        $channel = $request->input('channel', 'email');

        if ($channel === 'email') {
            if (! $user->email) {
                return response()->json(['message' => 'Your account has no email address.'], 422);
            }
            try {
                $smtp = SettingsStore::mail();
                if (($smtp['driver'] ?? '') === 'smtp') {
                    config(['mail.default' => 'smtp', 'mail.mailers.smtp.host' => $smtp['host'] ?? '', 'mail.mailers.smtp.port' => (int) ($smtp['port'] ?? 587), 'mail.mailers.smtp.username' => $smtp['username'] ?? null, 'mail.mailers.smtp.password' => $smtp['password'] ?? null, 'mail.mailers.smtp.encryption' => ($smtp['encryption'] ?? 'tls') === 'none' ? null : ($smtp['encryption'] ?? 'tls'), 'mail.from.address' => $smtp['from_address'] ?? config('mail.from.address'), 'mail.from.name' => $smtp['from_name'] ?? config('mail.from.name')]);
                }
                Mail::raw(
                    "This is a test notification from Visioner One.\n\nIf you received this, your ".$channel." channel is configured correctly.",
                    fn ($m) => $m->to($user->email)->subject('Visioner One test notification')
                );
            } catch (\Throwable $e) {
                return response()->json(['message' => 'Test failed: '.$e->getMessage()], 422);
            }
        }

        \App\Services\ActivityLogger::log(
            'settings.notification_test',
            "Test {$channel} notification sent to ".($user->email ?: $user->phone),
            null,
            ['channel' => $channel]
        );

        return response()->json(['message' => "Test {$channel} notification dispatched."]);
    }
}
