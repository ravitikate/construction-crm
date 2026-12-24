<?php

namespace App\Modules\Planning\Providers;

use Illuminate\Support\ServiceProvider;

/**
 * Planning module — self-contained: its models, controllers, services,
 * routes/api.php and database migrations all live inside app/Modules/Planning.
 * Loaded only when config('modules.planning.enabled') is true, so removing
 * the folder + the config line removes the module completely.
 */
class PlanningServiceProvider extends ServiceProvider
{
    private function enabled(): bool
    {
        return \App\Support\ModuleRegistry::enabled('planning');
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
    }
}
