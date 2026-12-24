<?php

namespace App\Modules\Settings\Providers;

use App\Modules\Settings\Services\SettingsStore;
use App\Support\ModuleHooks;
use Illuminate\Support\ServiceProvider;

/**
 * Settings module — self-contained: its models, controllers, services,
 * routes/api.php and database migrations all live inside app/Modules/Settings.
 * Loaded only when config('modules.settings.enabled') is true.
 */
class SettingsServiceProvider extends ServiceProvider
{
    private function enabled(): bool
    {
        return \App\Support\ModuleRegistry::enabled('settings');
    }

    public function register(): void
    {
        if (! $this->enabled()) {
            return;
        }
        $this->loadMigrationsFrom(__DIR__.'/../Database/Migrations');
    }

    public function boot(): void
    {
        if (! $this->enabled()) {
            return;
        }
        if (is_file(__DIR__.'/../routes/api.php')) {
            $this->loadRoutesFrom(__DIR__.'/../routes/api.php');
        }

        // Other modules (billing notifications, PO emails…) read settings through this hook.
        ModuleHooks::register('settings.notifications', fn () => SettingsStore::notifications());
        ModuleHooks::register('settings.mail', fn () => SettingsStore::mail());
        ModuleHooks::register('settings.debit_stage', fn () => SettingsStore::debitStage());
        ModuleHooks::register('settings.pagination_page_size', fn () => SettingsStore::paginationPageSize());
    }
}
