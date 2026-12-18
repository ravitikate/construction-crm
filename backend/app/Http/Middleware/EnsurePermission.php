<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Route guard. Accepts one or more permissions separated by "|" (any-of):
 *   permission:work_orders.create
 *   permission:permissions.manage|members.view
 * The admin (or a role holding at least one of the module.action permissions) passes.
 */
class EnsurePermission
{
    public function handle(Request $request, Closure $next, string $permission): Response
    {
        $user = $request->user();
        if (! $user) {
            return response()->json(['message' => 'Unauthenticated.'], 401);
        }

        $candidates = explode('|', $permission);

        foreach ($candidates as $candidate) {
            [$module, $action] = array_pad(explode('.', $candidate, 2), 2, 'view');
            if ($user->hasPermission($module, $action)) {
                return $next($request);
            }
        }

        return response()->json([
            'message' => "You don't have permission for this action.",
            'required' => $candidates,
        ], 403);
    }
}
