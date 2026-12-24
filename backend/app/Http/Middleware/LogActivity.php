<?php

namespace App\Http\Middleware;

use App\Services\ActivityLogger;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Global activity log: every authenticated write (POST/PUT/PATCH/DELETE) on
 * /api/* is stored in `activity_logs` — who did what, when, and to which
 * resource. Business actions (approve, reject, debit note, …) also add their
 * own explicit entries via ActivityLogger::log().
 */
class LogActivity
{
    private const VERBS = ['POST' => 'created', 'PUT' => 'updated', 'PATCH' => 'updated', 'DELETE' => 'deleted'];

    public function handle(Request $request, Closure $next): Response
    {
        $response = $next($request);

        try {
            $method = $request->method();
            if (! isset(self::VERBS[$method]) || ! $request->is('api/*')) {
                return $response;
            }
            $status = $response->getStatusCode();
            if ($status >= 400) {
                return $response;
            }
            $user = $request->user() ?? auth('sanctum')->user();
            if (! $user) {
                return $response;
            }
            // If the controller already wrote a business log entry, skip the generic one.
            if (ActivityLogger::$written) {
                return $response;
            }
            // Skip the activity-log endpoint noise and auth noise (auth logs explicitly)
            $path = trim(preg_replace('#^api/#', '', $request->path()), '/');
            if (str_starts_with($path, 'activity-logs') || in_array($path, ['login', 'logout'])) {
                return $response;
            }

            // /bills/12/act → resource "bills", id 12, action "act"
            $segments = explode('/', $path);
            $resource = $segments[0] ?? 'api';
            $subjectId = null;
            $actionExtra = '';
            if (isset($segments[1]) && ctype_digit($segments[1])) {
                $subjectId = (int) $segments[1];
                if (isset($segments[2])) {
                    $actionExtra = '.'.$segments[2];
                }
            } elseif (isset($segments[1]) && ! ctype_digit($segments[1])) {
                $actionExtra = '.'.$segments[1];
            } elseif (isset($segments[1]) && ctype_digit($segments[1]) && count($segments) === 2) {
                $subjectId = (int) $segments[1];
            }

            $verb = self::VERBS[$method];
            // e.g. bills.12.act POST → action "bills.act"
            $action = str_replace('-', '_', $resource).($actionExtra ?: '').'.'.$verb;

            ActivityLogger::log(
                $action,
                sprintf('%s %s %s', $verb, $resource, $subjectId ? "#{$subjectId}" : ''),
                ['type' => rtrim($resource, 's'), 'id' => $subjectId],
                ['method' => $method, 'path' => $path, 'status' => $status],
                $user
            );
        } catch (\Throwable $e) {
            // never break a request because of logging
        }

        return $response;
    }
}
