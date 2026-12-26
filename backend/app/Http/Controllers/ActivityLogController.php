<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use Illuminate\Http\Request;

/**
 * Settings → Activity Log: full audit trail of every action in the app.
 */
class ActivityLogController extends Controller
{
    public function index(Request $request)
    {
        $q = ActivityLog::query()->orderByDesc('id');
        $user = $request->user();
        if ($user && ! $user->isSuperAdmin() && $user->tenant_id) {
            $tenantUserIds = \App\Models\User::where('tenant_id', $user->tenant_id)->pluck('id');
            $q->whereIn('user_id', $tenantUserIds);
        }

        if ($request->filled('q')) {
            $s = $request->q;
            $q->where(fn ($w) => $w->where('description', 'like', "%{$s}%")
                ->orWhere('action', 'like', "%{$s}%")
                ->orWhere('user_name', 'like', "%{$s}%"));
        }
        if ($request->filled('action')) {
            $q->where('action', 'like', $request->action.'%');
        }
        if ($request->filled('user_id')) {
            $q->where('user_id', $request->user_id);
        }
        if ($request->filled('from')) {
            $q->whereDate('created_at', '>=', $request->from);
        }
        if ($request->filled('to')) {
            $q->whereDate('created_at', '<=', $request->to);
        }

        $page = $this->paginateQuery($request, $q);

        return response()->json([
            'data' => $page->items(),
            'current_page' => $page->currentPage(),
            'per_page' => $page->perPage(),
            'has_more_pages' => $page->hasMorePages(),
            'next_page_url' => $page->nextPageUrl(),
            'prev_page_url' => $page->previousPageUrl(),
            'actions' => ActivityLog::query()->select('action')->distinct()->orderBy('action')->pluck('action'),
        ]);
    }
}
