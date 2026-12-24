<?php

use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

// Reminder schedule: run `php artisan schedule:run` every minute from cron;
// the task itself runs daily and only sends for overdue approval rows.
\Illuminate\Support\Facades\Schedule::command('billing:send-pending-reminders')->dailyAt('09:00')->withoutOverlapping();
