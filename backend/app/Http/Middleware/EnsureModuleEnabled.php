<?php

namespace App\Http\Middleware;

use App\Support\ModuleRegistry;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Route guard for module endpoints: `module:billing`.
 * Returns 404 (not 403) when the module is switched off, so a disabled
 * module looks exactly like it does not exist — even when routes were
 * compiled into a route cache before the toggle.
 */
class EnsureModuleEnabled
{
    public function handle(Request $request, Closure $next, string $module): Response
    {
        if (! ModuleRegistry::enabled($module)) {
            return response()->json(['message' => "The {$module} module is switched off."], 404);
        }

        return $next($request);
    }
}
