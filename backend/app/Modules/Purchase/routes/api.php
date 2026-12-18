<?php

use App\Modules\Purchase\Http\Controllers\PurchaseOrderController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Purchase module routes
|--------------------------------------------------------------------------
| Purchase orders (PO) — a separate module from Billing. Its own models,
| routes, migrations and provider under app/Modules/Purchase.
*/

Route::middleware(['api', 'auth:sanctum', 'module:purchase'])->prefix('api')->group(function () {
    Route::get('/purchase-orders', [PurchaseOrderController::class, 'index']);
    Route::post('/purchase-orders', [PurchaseOrderController::class, 'store'])->middleware('permission:purchase_orders.create');
    Route::post('/purchase-orders/parse', [PurchaseOrderController::class, 'parse'])->middleware('permission:purchase_orders.create|purchase_orders.edit');
    Route::get('/purchase-orders/wbs-options', [PurchaseOrderController::class, 'wbsOptions']);
    Route::get('/purchase-orders/{purchaseOrder}', [PurchaseOrderController::class, 'show']);
    Route::post('/purchase-orders/{purchaseOrder}/close', [PurchaseOrderController::class, 'close'])->middleware('permission:purchase_orders.close');
    Route::put('/purchase-orders/{purchaseOrder}', [PurchaseOrderController::class, 'update'])->middleware('permission:purchase_orders.edit');
    Route::patch('/purchase-orders/{purchaseOrder}/status', [PurchaseOrderController::class, 'setStatus'])->middleware('permission:purchase_orders.validate');
    Route::delete('/purchase-orders/{purchaseOrder}', [PurchaseOrderController::class, 'destroy'])->middleware('permission:purchase_orders.delete');
});
