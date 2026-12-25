<?php

use App\Modules\Billing\Http\Controllers\AbstractBillController;
use App\Modules\Billing\Http\Controllers\ApprovalFlowController;
use App\Modules\Billing\Http\Controllers\BudgetController;
use App\Modules\Billing\Http\Controllers\NotificationController;
use App\Modules\Billing\Http\Controllers\OrderDateExtensionController;
use App\Modules\Billing\Http\Controllers\TaxBillController;
use App\Modules\Billing\Http\Controllers\WorkOrderController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Billing module routes
|--------------------------------------------------------------------------
| Loaded by BillingServiceProvider (only when config/modules.php has
| billing.enabled = true). Everything billing lives under /api.
*/

Route::middleware(['api', 'auth:sanctum', 'module:billing'])->prefix('api')->group(function () {

    // Approval sequence (project-level, with subproject-level provisioning)
    Route::get('/approval-flows', [ApprovalFlowController::class, 'show'])->middleware('permission:approval_flows.view');
    Route::post('/approval-flows', [ApprovalFlowController::class, 'store'])->middleware('permission:approval_flows.manage');
    Route::delete('/approval-flows/{approvalFlow}', [ApprovalFlowController::class, 'destroy'])->middleware('permission:approval_flows.manage');

    // Budgets
    Route::get('/budgets', [BudgetController::class, 'index']);
    Route::post('/budgets', [BudgetController::class, 'store'])->middleware('permission:budgets.create');
    Route::post('/budgets/import', [BudgetController::class, 'import'])->middleware('permission:budgets.create');
    Route::post('/budgets/parse', [BudgetController::class, 'parse'])->middleware('permission:budgets.create');
    Route::get('/budgets/{budget}', [BudgetController::class, 'show']);
    Route::put('/budgets/{budget}', [BudgetController::class, 'update'])->middleware('permission:budgets.edit');
    Route::patch('/budgets/{budget}/status', [BudgetController::class, 'setStatus'])->middleware('permission:budgets.validate');
    Route::delete('/budgets/{budget}', [BudgetController::class, 'destroy'])->middleware('permission:budgets.delete');

    // Work orders
    Route::get('/work-orders', [WorkOrderController::class, 'index']);
    Route::get('/work-orders/budget-wbs', [WorkOrderController::class, 'budgetWbs'])->middleware('permission:work_orders.create|work_orders.edit');
    Route::post('/work-orders', [WorkOrderController::class, 'store'])->middleware('permission:work_orders.create');
    Route::post('/work-orders/import-boq', [WorkOrderController::class, 'importBoq'])->middleware('permission:work_orders.create');
    Route::get('/work-orders/{workOrder}', [WorkOrderController::class, 'show']);
    Route::post('/work-orders/{workOrder}/close', [WorkOrderController::class, 'close'])->middleware('permission:work_orders.close');
    Route::put('/work-orders/{workOrder}', [WorkOrderController::class, 'update'])->middleware('permission:work_orders.edit');
    Route::patch('/work-orders/{workOrder}/status', [WorkOrderController::class, 'setStatus'])->middleware('permission:work_orders.validate');
    Route::delete('/work-orders/{workOrder}', [WorkOrderController::class, 'destroy'])->middleware('permission:work_orders.delete');

    // Work Order / Purchase Order expected date extension requests
    Route::get('/date-extensions', [OrderDateExtensionController::class, 'index']);
    Route::post('/date-extensions', [OrderDateExtensionController::class, 'store'])->middleware('permission:date_extensions.create|work_orders.create|work_orders.edit|purchase_orders.create|purchase_orders.edit');
    Route::post('/date-extensions/{extension}/act', [OrderDateExtensionController::class, 'act'])->middleware('permission:date_extensions.approve|work_orders.validate|purchase_orders.validate');

    // Tax Bills are distinct records from Abstracts.
    Route::get('/tax-bills', [TaxBillController::class, 'index']);
    Route::get('/tax-bills/{taxBill}', [TaxBillController::class, 'show'])->whereNumber('taxBill');
    Route::post('/tax-bills/{taxBill}/act', [TaxBillController::class, 'act'])->whereNumber('taxBill');

    // Abstracts (RA quantities + the single approval stage)
    Route::get('/bills', [AbstractBillController::class, 'index']);
    Route::get('/bills/pending', [AbstractBillController::class, 'pending']);
    Route::get('/bills/accounts-queue', [AbstractBillController::class, 'accountsQueue'])->middleware('permission:payments.view');
    Route::get('/bills/delay-report', [AbstractBillController::class, 'delayReport'])->middleware('permission:bills.view');
    Route::get('/instance-debits', [AbstractBillController::class, 'instanceDebits'])->middleware('permission:instance_debits.view|payments.create');
    Route::post('/instance-debits', [AbstractBillController::class, 'createInstanceDebit'])->middleware('permission:instance_debits.create|payments.create');
    Route::post('/bills', [AbstractBillController::class, 'store']);
    Route::get('/bills/{abstractBill}/documents/{billDocument}', [AbstractBillController::class, 'downloadDocument'])
        ->whereNumber('abstractBill')->whereNumber('billDocument');
    Route::get('/bills/{abstractBill}', [AbstractBillController::class, 'show'])->whereNumber('abstractBill');
    Route::put('/bills/{abstractBill}', [AbstractBillController::class, 'update']);
    Route::post('/bills/{abstractBill}/submit', [AbstractBillController::class, 'submit']);
    Route::post('/bills/{abstractBill}/act', [AbstractBillController::class, 'act']);
    Route::post('/bills/{abstractBill}/debit-note', [AbstractBillController::class, 'saveDebit']);
    Route::delete('/bills/{abstractBill}/debit-note', [AbstractBillController::class, 'deleteDebit']);
    Route::post('/bills/{abstractBill}/messages', [AbstractBillController::class, 'message']);
    Route::post('/bills/{abstractBill}/holds/{hold}/release', [AbstractBillController::class, 'releaseHold']);
    Route::post('/bills/{abstractBill}/invoice', [AbstractBillController::class, 'submitInvoice']);
    Route::post('/bills/{abstractBill}/payments', [AbstractBillController::class, 'recordPayment'])->middleware('permission:payments.create');
    Route::get('/bills/{abstractBill}/topsheet', [AbstractBillController::class, 'topsheet']);
    Route::delete('/bills/{abstractBill}', [AbstractBillController::class, 'destroy']);

    // Notification log (bill tracking feed)
    Route::get('/notifications', [NotificationController::class, 'index']);
});
