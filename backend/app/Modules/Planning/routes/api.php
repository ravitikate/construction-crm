<?php

use App\Modules\Planning\Http\Controllers\PlanTaskController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Planning module routes (scaffold)
|--------------------------------------------------------------------------
| Loaded by PlanningServiceProvider only when planning.enabled = true.
*/

Route::middleware(['api', 'auth:sanctum', 'module:planning'])->prefix('api')->group(function () {
    Route::get('/plan-tasks', [PlanTaskController::class, 'index']);
    Route::post('/plan-tasks', [PlanTaskController::class, 'store']);
    Route::put('/plan-tasks/{planTask}', [PlanTaskController::class, 'update']);
    Route::delete('/plan-tasks/{planTask}', [PlanTaskController::class, 'destroy']);
});
