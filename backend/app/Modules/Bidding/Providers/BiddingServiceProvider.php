<?php

namespace App\Modules\Bidding\Providers;

use Illuminate\Support\ServiceProvider;

/**
 * Bidding module — self-contained: its models, controllers, services,
 * routes/api.php and database migrations all live inside app/Modules/Bidding.
 * Loaded only when config('modules.bidding.enabled') is true, so removing
 * the folder + the config line removes the module completely.
 */
class BiddingServiceProvider extends ServiceProvider
{
    private function enabled(): bool
    {
        return \App\Support\ModuleRegistry::enabled('bidding');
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
