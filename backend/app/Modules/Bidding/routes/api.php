<?php

use App\Modules\Bidding\Http\Controllers\BidController;
use Illuminate\Support\Facades\Route;

/*
|--------------------------------------------------------------------------
| Bidding module routes (scaffold)
|--------------------------------------------------------------------------
| Loaded by BiddingServiceProvider only when bidding.enabled = true.
*/

Route::middleware(['api', 'auth:sanctum', 'module:bidding'])->prefix('api')->group(function () {
    Route::get('/bids', [BidController::class, 'index']);
    Route::post('/bids', [BidController::class, 'store']);
    Route::put('/bids/{bid}', [BidController::class, 'update']);
    Route::delete('/bids/{bid}', [BidController::class, 'destroy']);
});
