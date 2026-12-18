<?php

namespace App\Modules\Billing\Http\Controllers;

use App\Http\Controllers\Controller;
use App\Modules\Billing\Models\NotificationLog;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();
        $q = NotificationLog::orderByDesc('id');
        if ($user->user_type === 'vendor') {
            $q->where('user_id', $user->id);
        }
        if ($request->filled('channel')) $q->where('channel', $request->channel);
        return response()->json($this->paginateQuery($request, $q));
    }
}
