<?php

namespace App\Modules\Billing\Services;

use App\Modules\Billing\Models\AbstractBill;
use App\Modules\Billing\Models\NotificationLog;
use App\Modules\Settings\Models\EmailTemplate;
use App\Modules\Settings\Services\SettingsStore;
use App\Models\User;
use Illuminate\Support\Facades\Mail;

/**
 * Sends bill tracking updates on email / SMS / WhatsApp / push.
 *
 * Which channels are active is controlled from Settings → Notification Settings
 * (per-channel enable + per-event toggles, stored by the Settings module).
 * Email goes via the Laravel mailer (log driver in dev); SMS & WhatsApp are
 * recorded in notification_logs (plug provider credentials in to send for real);
 * push = in-app notification entry shown in the bell / notifications page.
 */
class NotificationService
{
    public const CHANNELS = ['email', 'sms', 'whatsapp', 'push'];

    /** Event → billing-facing event key used in the settings matrix. */
    private const EVENT_MAP = [
        'submitted' => 'abstract_submitted',
        'sent_for_approval' => 'abstract_submitted',
        'approved' => 'abstract_approved',
        'rejected' => 'abstract_rejected',
        'invoice_submitted' => 'invoice_submitted',
        'observation' => 'observation_raised',
        'message' => 'observation_raised',
        'payment' => 'payment_recorded',
        'approved_level' => 'abstract_approved',
        'returned_to_level_one' => 'abstract_rejected',
        'pending_reminder' => 'abstract_approved',
    ];

    /** Read notification settings without importing the Settings module. */
    private function settings(): array
    {
        return \App\Support\ModuleHooks::run('settings.notifications', null, []) ?: [];
    }

    private function shouldSend(string $event, string $channel): bool
    {
        $cfg = $this->settings();
        if (! $cfg) {
            return $channel === 'email'; // safe default when the settings module is off
        }
        $key = self::EVENT_MAP[$event] ?? $event;
        $channelOn = (bool) ($cfg['channels'][$channel]['enabled'] ?? false);
        $eventOn = (bool) ($cfg['events'][$key][$channel] ?? false);
        return $channelOn && $eventOn;
    }

    public function notifyBill(AbstractBill $bill, string $event, array $extra = []): void
    {
        $bill->loadMissing('workOrder.vendor', 'workOrder.project');
        $wo = $bill->workOrder;
        [$subject, $body] = $this->renderTemplate($bill, $event, $extra);

        $recipients = $this->recipientsFor($bill, $event, $extra);

        foreach ($recipients as $user) {
            foreach (self::CHANNELS as $channel) {
                if (! $this->shouldSend($event, $channel)) {
                    continue;
                }
                $to = match ($channel) {
                    'email' => $user->email,
                    'sms', 'whatsapp' => $user->phone,
                    'push' => 'app:'.$user->id,
                };
                if (! $to) {
                    continue;
                }
                $this->dispatch($user, $channel, $to, $subject, $body, self::EVENT_MAP[$event] ?? $event, $bill);
            }
        }
    }

    /** Choose event/status template automatically and interpolate safe values. */
    private function renderTemplate(AbstractBill $bill, string $event, array $extra): array
    {
        $key = match ($event) {
            'submitted', 'sent_for_approval' => 'abstract_received',
            'approved_level' => 'approved_next',
            'returned_to_level_one' => 'returned_to_level_one',
            'approved' => $bill->status === 'abstract_approved' ? 'abstract_approved' : ($bill->status === 'approved' ? 'approved_final' : 'approved_next'),
            'rejected' => 'rejected',
            'invoice_submitted' => 'invoice_received',
            'payment' => ((float) $bill->payments()->sum('amount') >= (float) $bill->net_payable) ? 'paid' : 'partially_paid',
            'pending_reminder' => 'pending_reminder',
            'observation', 'message' => 'observation',
            default => $event,
        };
        $template = class_exists(EmailTemplate::class) ? EmailTemplate::where('event_key', $key)->where('is_active', true)->first() : null;
        $bill->loadMissing('workOrder.project', 'workOrder.subproject', 'workOrder.vendor');
        $approver = $bill->approvals()->where('status', 'pending')->with('approver')->orderBy('level')->first()?->approver;
        $paid = (float) $bill->payments()->sum('amount');
        $values = [
            '{{bill_number}}' => $bill->abstract_number ?? '', '{{ra_no}}' => $bill->ra_no ?? '',
            '{{project}}' => $bill->workOrder?->project?->name ?? '', '{{subproject}}' => $bill->workOrder?->subproject?->name ?? '',
            '{{vendor}}' => $bill->workOrder?->vendor?->name ?? '', '{{amount}}' => number_format((float) $bill->gross_amount, 2),
            '{{net_payable}}' => number_format((float) $bill->net_payable, 2), '{{payment_amount}}' => number_format((float) ($extra['amount'] ?? $extra['payment_amount'] ?? 0), 2),
            '{{balance}}' => number_format(max(0, (float) $bill->net_payable - $paid), 2), '{{approver}}' => $approver?->name ?? 'Approver',
            '{{next_approver}}' => $extra['next_approver'] ?? $approver?->name ?? 'Accounts Team', '{{actor}}' => $extra['actor'] ?? ($extra['user'] ?? null)?->name ?? 'BuildBill',
            '{{remarks}}' => $extra['remarks'] ?? $extra['comment'] ?? '', '{{days_pending}}' => $extra['days_pending'] ?? '2',
            '{{bill_url}}' => $this->frontendUrl().'/bills/'.$bill->id, '{{company}}' => config('app.name', 'BuildBill'),
        ];
        $subject = $template?->subject ?? "RA Bill #{$bill->ra_no} ({$bill->abstract_number}) — ".ucfirst(str_replace('_', ' ', $event));
        $body = $template?->body ?? $this->composeBody($bill, $event, $extra);
        return [strtr($subject, $values), strtr($body, $values)];
    }

    public function composeBody(AbstractBill $bill, string $event, array $extra = []): string
    {
        $wo = $bill->workOrder;
        $lines = [
            "Project: {$wo->project?->name} / {$wo->subproject?->name}",
            "Work Order: {$wo->order_number}",
            "Vendor: {$wo->vendor?->name}",
            "RA Bill: #{$bill->ra_no} ({$bill->abstract_number})",
            "Status: ".strtoupper(str_replace('_', ' ', $bill->status)),
        ];
        if ($event === 'returned_to_level_one') {
            $lines[] = 'This Bill was returned to Level 1 for another review.';
        }
        if ($bill->net_payable) {
            $lines[] = 'Net Payable: ₹ '.number_format((float) $bill->net_payable, 2);
        }
        if (! empty($extra['remarks'])) {
            $lines[] = 'Remarks: '.$extra['remarks'];
        }
        if (! empty($extra['comment'])) {
            $lines[] = 'Message: '.$extra['comment'];
        }
        $lines[] = 'Track live: '.$this->frontendUrl().'/bills/'.$bill->id;
        return implode(PHP_EOL, $lines);
    }

    private function frontendUrl(): string
    {
        return rtrim((string) (config('app.frontend_url') ?: config('app.url') ?: 'http://localhost:3002'), '/');
    }

    /** Who should receive this event. */
    public function recipientsFor(AbstractBill $bill, string $event, array $extra = []): array
    {
        $users = collect();
        $wo = $bill->workOrder;

        // The vendor's user accounts always track their own bills
        $users = $users->merge(User::where('vendor_id', $wo->vendor_id)->where('is_active', true)->get());

        // On approval events, notify the next approver (if pending)
        if (in_array($event, ['submitted', 'sent_for_approval', 'observation', 'message', 'pending_reminder'])) {
            $next = $bill->approvals()->where('status', 'pending')->orderBy('level')->first();
            if ($next) {
                $users->push($next->approver);
            }
        }
        if (in_array($event, ['approved', 'rejected', 'message', 'observation'])) {
            $pending = $bill->approvals()->where('status', 'pending')->orderBy('level')->first();
            if ($pending) {
                $users->push($pending->approver);
            }
            // and the submitter
            if ($bill->submitter) {
                $users->push($bill->submitter);
            }
        }
        if (in_array($event, ['approved', 'approved_level'])) {
            $next = $bill->approvals()->where('status', 'pending')->with('approver')->orderBy('level')->first();
            if ($next?->approver) $users->push($next->approver);
            if ($event === 'approved' && $bill->status === 'approved') {
                $users = $users->merge(User::whereHas('role', fn ($q) => $q->where('slug', 'accounts'))->where('is_active', true)->get());
            }
        }
        if ($event === 'invoice_submitted') {
            // Accounts + approvers of the flow follow invoice submission.
            $users = $users->merge(User::whereHas('role', fn ($q) => $q->where('slug', 'accounts'))->where('is_active', true)->get());
            foreach ($bill->approvals()->with('approver')->get() as $a) {
                if ($a->approver) {
                    $users->push($a->approver);
                }
            }
        }
        if (! empty($extra['user'])) {
            $users->push($extra['user']);
        }

        return $users->filter()->unique('id')->values()->all();
    }

    private function dispatch(User $user, string $channel, string $to, string $subject, string $body, string $eventKey, ?AbstractBill $bill = null): void
    {
        $status = 'sent';
        try {
            if ($channel === 'email') {
                $smtp = \App\Support\ModuleHooks::run('settings.mail', null, []);
                $smtp = is_array($smtp) ? $smtp : [];
                $fromAddress = trim((string) ($smtp['from_address'] ?? ''));
                if ($fromAddress === '') {
                    $fromAddress = trim((string) config('mail.from.address', ''));
                }
                if ($fromAddress === '') {
                    $fromAddress = 'no-reply@visionerone.local';
                }
                $fromName = trim((string) ($smtp['from_name'] ?? ''));
                if ($fromName === '') {
                    $fromName = trim((string) config('mail.from.name', ''));
                }
                if ($fromName === '') {
                    $fromName = (string) config('app.name', 'Visioner One');
                }
                if (($smtp['driver'] ?? '') === 'smtp') {
                    config([
                        'mail.default' => 'smtp',
                        'mail.mailers.smtp.host' => $smtp['host'] ?? '',
                        'mail.mailers.smtp.port' => (int) ($smtp['port'] ?? 587),
                        'mail.mailers.smtp.username' => $smtp['username'] ?? null,
                        'mail.mailers.smtp.password' => $smtp['password'] ?? null,
                        'mail.mailers.smtp.encryption' => ($smtp['encryption'] ?? 'tls') === 'none' ? null : ($smtp['encryption'] ?? 'tls'),
                        'mail.from.address' => $fromAddress,
                        'mail.from.name' => $fromName,
                    ]);
                    Mail::purge('smtp');
                }
                Mail::raw($body, function ($m) use ($to, $subject, $fromAddress, $fromName) {
                    $m->from($fromAddress, $fromName)->to($to)->subject($subject);
                });
            }
            // sms / whatsapp: log only unless a provider is configured
            elseif ($channel === 'sms' && config('services.sms.key')) {
                // TODO: call provider HTTP API here
            } elseif ($channel === 'whatsapp' && config('services.whatsapp.token')) {
                // TODO: call Meta Cloud API here
            }
        } catch (\Throwable $e) {
            $status = 'failed: '.$e->getMessage();
        }

        NotificationLog::create([
            'user_id' => $user->id,
            'channel' => $channel,
            'to_address' => $to,
            'subject' => $subject,
            'body' => $body,
            'status' => $status,
        ]);
    }
}
