<?php

use App\Modules\Settings\Http\Controllers\BrandingController;
use App\Modules\Settings\Http\Controllers\DisplaySettingController;
use App\Modules\Settings\Http\Controllers\EmailTemplateController;
use App\Modules\Settings\Http\Controllers\LandingPageController;
use App\Modules\Settings\Http\Controllers\NotificationSettingController;
use App\Modules\Settings\Http\Controllers\SettingController;
use App\Modules\Settings\Http\Controllers\WbsController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Settings module routes
|--------------------------------------------------------------------------
| Dropdown masters, branding, and notification configuration.
| Loaded by SettingsServiceProvider when settings.enabled = true.
*/

Route::middleware(['api', 'module:settings'])->prefix('api')->group(function () {
    Route::get('/branding', [BrandingController::class, 'show']);
    Route::get('/branding/logo', [BrandingController::class, 'logo']);
    Route::get('/branding/logo/{variant}', [BrandingController::class, 'logoVariant'])->where('variant', 'light|dark');
    Route::get('/branding/favicon', [BrandingController::class, 'favicon']);

    // Public website content (rendered by the public landing page).
    Route::get('/landing-page', [LandingPageController::class, 'show']);
});

Route::middleware(['api', 'auth:sanctum', 'module:settings'])->prefix('api')->group(function () {
    // The landing page is owned by the "SEO" role; admins keep access too.
    Route::put('/settings/landing-page', [LandingPageController::class, 'update'])->middleware('permission:landing.manage|permissions.manage|masters.manage');

    Route::post('/settings/branding/logo', [BrandingController::class, 'upload'])->middleware('permission:permissions.manage|masters.manage');
    Route::delete('/settings/branding/logo', [BrandingController::class, 'reset'])->middleware('permission:permissions.manage|masters.manage');
    Route::post('/settings/branding/logo/{variant}', [BrandingController::class, 'uploadVariant'])->where('variant', 'light|dark')->middleware('permission:permissions.manage|masters.manage');
    Route::delete('/settings/branding/logo/{variant}', [BrandingController::class, 'resetVariant'])->where('variant', 'light|dark')->middleware('permission:permissions.manage|masters.manage');
    Route::post('/settings/branding/favicon', [BrandingController::class, 'uploadFavicon'])->middleware('permission:permissions.manage|masters.manage');
    Route::delete('/settings/branding/favicon', [BrandingController::class, 'resetFavicon'])->middleware('permission:permissions.manage|masters.manage');

    Route::get('/settings/topsheet', [SettingController::class, 'topsheetSettings']);
    Route::put('/settings/topsheet', [SettingController::class, 'updateTopsheetSettings'])->middleware('permission:permissions.manage|masters.manage|branding.manage|display_settings.manage');

    Route::get('/settings/options', [SettingController::class, 'options']);
    Route::get('/settings/options/{type}', [SettingController::class, 'byType'])->middleware('permission:permissions.manage|masters.manage');
    Route::post('/settings/options', [SettingController::class, 'store'])->middleware('permission:permissions.manage|masters.manage|projects.create|projects.edit|work_orders.create|work_orders.edit|budgets.create|budgets.edit|purchase_orders.create|purchase_orders.edit');
    Route::put('/settings/options/{option}', [SettingController::class, 'update'])->middleware('permission:permissions.manage|masters.manage');
    Route::delete('/settings/options/{option}', [SettingController::class, 'destroy'])->middleware('permission:permissions.manage|masters.manage');

    // Default budget heads per building type
    Route::get('/settings/building-type-heads', [SettingController::class, 'buildingTypeHeads'])->middleware('permission:permissions.manage|masters.manage|projects.create|projects.edit');
    Route::put('/settings/building-type-heads/{option}', [SettingController::class, 'syncBuildingTypeHeads'])->middleware('permission:permissions.manage|masters.manage');

    // WBS codes per tower; the budget, work order and PO forms read them as suggestions
    Route::get('/settings/wbs', [WbsController::class, 'index'])->middleware('permission:permissions.manage|masters.manage|budgets.create|budgets.edit|work_orders.create|work_orders.edit|purchase_orders.create|purchase_orders.edit');
    Route::post('/settings/wbs', [WbsController::class, 'store'])->middleware('permission:permissions.manage|masters.manage');
    Route::post('/settings/wbs/main', [WbsController::class, 'storeMain'])->middleware('permission:permissions.manage|masters.manage|budgets.create|budgets.edit');
    Route::post('/settings/wbs/add-used', [WbsController::class, 'addUsed'])->middleware('permission:permissions.manage|masters.manage');
    Route::put('/settings/wbs/budget-heads', [WbsController::class, 'syncBudgetHeads'])->middleware('permission:permissions.manage|masters.manage');
    Route::put('/settings/wbs/{wbsCode}', [WbsController::class, 'update'])->middleware('permission:permissions.manage|masters.manage');
    Route::delete('/settings/wbs/{wbsCode}', [WbsController::class, 'destroy'])->middleware('permission:permissions.manage|masters.manage');

    // Notification channel configuration (admin)
    Route::get('/settings/notifications', [NotificationSettingController::class, 'show'])->middleware('permission:permissions.manage|masters.manage');
    Route::put('/settings/notifications', [NotificationSettingController::class, 'update'])->middleware('permission:permissions.manage|masters.manage');
    Route::post('/settings/notifications/test', [NotificationSettingController::class, 'test'])->middleware('permission:permissions.manage|masters.manage');
    Route::get('/settings/display', [DisplaySettingController::class, 'show'])->middleware('permission:permissions.manage|masters.manage');
    Route::put('/settings/display', [DisplaySettingController::class, 'update'])->middleware('permission:permissions.manage|masters.manage');

    // Dynamic email templates (admin)
    Route::get('/settings/email-templates', [EmailTemplateController::class, 'index'])->middleware('permission:permissions.manage|masters.manage');
    Route::put('/settings/email-templates/{template}', [EmailTemplateController::class, 'update'])->middleware('permission:permissions.manage|masters.manage');
    Route::post('/settings/email-templates/{template}/reset', [EmailTemplateController::class, 'reset'])->middleware('permission:permissions.manage|masters.manage');
});
