<?php

namespace App\Modules\Settings\Services;

use App\Modules\Settings\Models\SettingValue;
use Illuminate\Support\Facades\Schema;

/**
 * Tiny key-value store for grouped settings (notification channels, event
 * toggles, provider credentials). Stored in `setting_values` as JSON.
 *
 * Other modules read these through a hook-safe static helper; if the settings
 * module is disabled (table missing) sensible defaults are returned.
 */
class SettingsStore
{
    public const DISPLAY_PAGE_SIZE_DEFAULT = 50;
    public const DISPLAY_PAGE_SIZE_OPTIONS = [10, 20, 50, 100];

    /** Default notification configuration. */
    public const NOTIFICATION_DEFAULTS = [
        'channels' => [
            'email' => ['enabled' => true, 'from_address' => '', 'from_name' => 'Visioner One'],
            'sms' => ['enabled' => true, 'provider' => '', 'api_key' => '', 'sender_id' => ''],
            'whatsapp' => ['enabled' => true, 'provider' => 'meta', 'token' => '', 'phone_number_id' => ''],
            'push' => ['enabled' => true],
        ],
        'events' => [
            'abstract_submitted' => ['email' => true, 'sms' => true, 'whatsapp' => true, 'push' => true],
            'abstract_approved' => ['email' => true, 'sms' => true, 'whatsapp' => true, 'push' => true],
            'abstract_rejected' => ['email' => true, 'sms' => true, 'whatsapp' => true, 'push' => true],
            'invoice_submitted' => ['email' => true, 'sms' => true, 'whatsapp' => true, 'push' => true],
            'observation_raised' => ['email' => true, 'sms' => true, 'whatsapp' => true, 'push' => true],
            'payment_recorded' => ['email' => true, 'sms' => true, 'whatsapp' => true, 'push' => true],
        ],
    ];

    private static function scopedGroup(string $group): string
    {
        // Keep platform-wide SaaS gateway settings strictly global
        if (str_starts_with($group, 'saas_')) {
            return $group;
        }
        $user = auth()->user();
        if ($user && ! $user->isSuperAdmin() && $user->tenant_id) {
            return "{$group}_t{$user->tenant_id}";
        }
        return $group;
    }

    public static function get(string $group, string $key, mixed $default = null): mixed
    {
        try {
            if (! Schema::hasTable('setting_values')) {
                return $default;
            }
            $scoped = self::scopedGroup($group);
            $row = SettingValue::where('group', $scoped)->where('key', $key)->first();
            if ($row) {
                return $row->value;
            }
            // Do not leak Super Admin / global settings into tenant-scoped pages
            if ($scoped !== $group) {
                return $default;
            }
            return $default;
        } catch (\Throwable $e) {
            return $default;
        }
    }

    public static function paginationPageSize(): int
    {
        $pageSize = filter_var(self::get('display', 'pagination_page_size', self::DISPLAY_PAGE_SIZE_DEFAULT), FILTER_VALIDATE_INT);

        return in_array($pageSize, self::DISPLAY_PAGE_SIZE_OPTIONS, true)
            ? $pageSize
            : self::DISPLAY_PAGE_SIZE_DEFAULT;
    }

    public static function put(string $group, string $key, mixed $value): void
    {
        SettingValue::updateOrCreate(
            ['group' => self::scopedGroup($group), 'key' => $key],
            ['value' => $value]
        );
    }

    /** Notification settings merged over defaults. */
    public static function notifications(): array
    {
        $saved = self::get('notifications', 'config', []);
        if (! is_array($saved)) {
            $saved = [];
        }
        $out = self::NOTIFICATION_DEFAULTS;
        foreach (['channels', 'events'] as $section) {
            foreach ($saved[$section] ?? [] as $k => $v) {
                $out[$section][$k] = array_merge($out[$section][$k] ?? [], is_array($v) ? $v : []);
            }
        }
        return $out;
    }

    /** Default SMTP / email configuration (Settings → Notification Settings → Email). */
    public const MAIL_DEFAULTS = [
        'driver' => 'smtp',          // smtp | log | array
        'host' => '',
        'port' => 587,
        'username' => '',
        'password' => '',
        'encryption' => 'tls',       // tls | ssl | none
        'from_address' => '',
        'from_name' => 'Visioner One',
    ];

    /** Email (SMTP) configuration merged over defaults. */
    public static function mail(): array
    {
        $saved = self::get('mail', 'config', []);
        if (! is_array($saved)) {
            $saved = [];
        }
        return array_merge(self::MAIL_DEFAULTS, $saved);
    }

    /**
     * When the debit-note option is available (admin-controlled):
     *  - abstract : at abstract / approval stage (before tax invoice)
     *  - invoice  : only after the tax invoice is received
     *  - both     : at either stage
     */
    public static function debitStage(): string
    {
        $stage = (string) self::get('billing', 'debit_stage', 'both');
        return in_array($stage, ['abstract', 'invoice', 'both'], true) ? $stage : 'both';
    }

    /** Default Top Sheet watermark & logo settings (per-company). */
    public const TOPSHEET_DEFAULTS = [
        'show_watermark' => true,
        'watermark_style' => 'both', // both | logo | text
        'watermark_text' => '',
        'watermark_opacity' => 0.065,
        'show_logo' => true,
        'logo_position' => 'top-left', // top-left | top-center | top-right | bottom-left | bottom-right
        'footer_note' => 'ACCOUNTS DEPARTMENT TO CHECK STATUTORY REQUIREMENT',
    ];

    public static function topsheet(): array
    {
        $saved = self::get('topsheet', 'config', []);
        if (! is_array($saved)) {
            $saved = [];
        }
        return array_merge(self::TOPSHEET_DEFAULTS, $saved);
    }

    /** Is a channel enabled globally AND for this event? */
    public static function shouldSend(string $event, string $channel): bool
    {
        $cfg = self::notifications();
        $channelOn = (bool) ($cfg['channels'][$channel]['enabled'] ?? false);
        $eventOn = (bool) ($cfg['events'][$event][$channel] ?? false);
        return $channelOn && $eventOn;
    }
}
