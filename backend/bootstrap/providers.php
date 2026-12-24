<?php

return [
    App\Providers\AppServiceProvider::class,
    App\Modules\Billing\Providers\BillingServiceProvider::class,
    App\Modules\Purchase\Providers\PurchaseServiceProvider::class,
    App\Modules\Settings\Providers\SettingsServiceProvider::class,
    App\Modules\Bidding\Providers\BiddingServiceProvider::class,
    App\Modules\Planning\Providers\PlanningServiceProvider::class,
];
