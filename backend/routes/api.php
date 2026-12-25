<?php

use App\Http\Controllers\ActivityLogController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\BillingCompanyController;
use App\Http\Controllers\ClientController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\ModuleController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\ProjectController;
use App\Http\Controllers\RoleController;
use App\Http\Controllers\SubprojectController;
use App\Http\Controllers\UserController;
use App\Http\Controllers\EmployeeDirectoryController;
use App\Http\Controllers\VendorController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Core API routes (standard Laravel routes/api.php)
|--------------------------------------------------------------------------
| Core = auth, users, roles & permissions, projects, towers, members,
| clients, vendors, billing companies. Feature modules (billing, settings,
| bidding, planning) are self-contained under app/Modules/<Name> and load
| their own routes/api.php via their ServiceProvider.
*/

Route::post('/login', [AuthController::class, 'login']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/me', [AuthController::class, 'me']);
    Route::post('/logout', [AuthController::class, 'logout']);

    Route::get('/dashboard', [DashboardController::class, 'index']);

    // Master data — core entities
    Route::get('/projects', [ProjectController::class, 'index']);
    Route::post('/projects', [ProjectController::class, 'store'])->middleware('permission:projects.create');
    Route::get('/projects/{project}', [ProjectController::class, 'show']);
    Route::get('/projects/{project}/details', [ProjectController::class, 'details']);
    Route::patch('/projects/{project}/active', [ProjectController::class, 'setActive'])->middleware('permission:projects.edit');
    Route::put('/projects/{project}', [ProjectController::class, 'update'])->middleware('permission:projects.edit');
    Route::delete('/projects/{project}', [ProjectController::class, 'destroy'])->middleware('permission:projects.delete');

    Route::get('/subprojects', [SubprojectController::class, 'index']);
    Route::get('/subprojects/code-options', [SubprojectController::class, 'codeOptions']);
    Route::get('/subprojects/{subproject}/details', [SubprojectController::class, 'details']);
    Route::post('/subprojects', [SubprojectController::class, 'store'])->middleware('permission:subprojects.create');
    Route::put('/subprojects/{subproject}', [SubprojectController::class, 'update'])->middleware('permission:subprojects.edit');
    Route::patch('/subprojects/{subproject}/active', [SubprojectController::class, 'setActive'])->middleware('permission:subprojects.edit');
    Route::delete('/subprojects/{subproject}', [SubprojectController::class, 'destroy'])->middleware('permission:subprojects.delete');

    Route::get('/clients', [ClientController::class, 'index']);
    Route::post('/clients', [ClientController::class, 'store'])->middleware('permission:clients.create');
    Route::put('/clients/{client}', [ClientController::class, 'update'])->middleware('permission:clients.edit');
    Route::delete('/clients/{client}', [ClientController::class, 'destroy'])->middleware('permission:clients.delete');

    Route::get('/billing-companies', [BillingCompanyController::class, 'index']);
    Route::post('/billing-companies', [BillingCompanyController::class, 'store'])->middleware('permission:billing_companies.create');
    Route::put('/billing-companies/{billingCompany}', [BillingCompanyController::class, 'update'])->middleware('permission:billing_companies.edit');
    Route::delete('/billing-companies/{billingCompany}', [BillingCompanyController::class, 'destroy'])->middleware('permission:billing_companies.delete');

    Route::get('/vendors', [VendorController::class, 'index']);
    Route::post('/vendors', [VendorController::class, 'store'])->middleware('permission:vendors.create');
    Route::put('/vendors/{vendor}', [VendorController::class, 'update'])->middleware('permission:vendors.edit');
    Route::delete('/vendors/{vendor}', [VendorController::class, 'destroy'])->middleware('permission:vendors.delete');

    Route::get('/products', [ProductController::class, 'index']);
    Route::post('/products', [ProductController::class, 'store']);
    Route::put('/products/{product}', [ProductController::class, 'update']);
    Route::delete('/products/{product}', [ProductController::class, 'destroy']);

    // Members / users
    Route::get('/departments', [EmployeeDirectoryController::class, 'departments'])->middleware('permission:members.view|members.create|members.edit');
    Route::get('/designations', [EmployeeDirectoryController::class, 'designations'])->middleware('permission:members.view|members.create|members.edit');
    Route::post('/departments', [EmployeeDirectoryController::class, 'addDepartment'])->middleware('permission:members.create|members.edit');
    Route::put('/departments/{department}', [EmployeeDirectoryController::class, 'updateDepartment'])->middleware('permission:members.edit');
    Route::delete('/departments/{department}', [EmployeeDirectoryController::class, 'deleteDepartment'])->middleware('permission:members.edit|members.delete');
    Route::post('/designations', [EmployeeDirectoryController::class, 'addDesignation'])->middleware('permission:members.create|members.edit');
    Route::put('/designations/{designation}', [EmployeeDirectoryController::class, 'updateDesignation'])->middleware('permission:members.edit');
    Route::delete('/designations/{designation}', [EmployeeDirectoryController::class, 'deleteDesignation'])->middleware('permission:members.edit|members.delete');
    Route::get('/users', [UserController::class, 'index'])->middleware('permission:members.view|members.create|subprojects.edit|subprojects.create|projects.edit|projects.create');
    Route::post('/users', [UserController::class, 'store'])->middleware('permission:members.create');
    Route::put('/users/{user}', [UserController::class, 'update'])->middleware('permission:members.edit');
    Route::delete('/users/{user}', [UserController::class, 'destroy'])->middleware('permission:members.delete');

    // Roles & permissions (admin-managed RBAC)
    Route::get('/roles', [RoleController::class, 'index'])->middleware('permission:permissions.manage|members.view');
    Route::post('/roles', [RoleController::class, 'store'])->middleware('permission:permissions.manage');
    Route::put('/roles/{role}', [RoleController::class, 'update'])->middleware('permission:permissions.manage');
    Route::delete('/roles/{role}', [RoleController::class, 'destroy'])->middleware('permission:permissions.manage');
    Route::get('/permissions', [RoleController::class, 'permissions'])->middleware('permission:permissions.manage|members.view');

    // Activity log (Settings → Activity Log) — admin only
    Route::get('/activity-logs', [ActivityLogController::class, 'index'])->middleware('permission:permissions.manage|activity_logs.view');

    // Modules manager (Settings → Modules) — admin only
    Route::get('/modules', [ModuleController::class, 'index'])->middleware('permission:permissions.manage');
    Route::put('/modules/{key}', [ModuleController::class, 'update'])->middleware('permission:permissions.manage');
});
