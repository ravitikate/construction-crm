<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Auth;

/**
 * Global activity logger — every create / update / delete / workflow action
 * is stored in the `activity_logs` table and shown on Settings → Activity Log.
 *
 * Usage:  ActivityLogger::log('bill.approved', "RA-3 approved by Rahul", $bill, ['level' => 2]);
 */
class ActivityLogger
{
    /** Set true when an explicit (business) log was written during this request. */
    public static bool $written = false;

    public static function log(string $action, string $description, mixed $subject = null, array $meta = [], ?User $user = null): ?ActivityLog
    {
        try {
            $user ??= Auth::user();
            $subjectType = null;
            $subjectId = null;
            if ($subject instanceof Model) {
                $subjectType = class_basename($subject);
                $subjectId = $subject->getKey();
            } elseif (is_array($subject)) {
                $subjectType = $subject['type'] ?? null;
                $subjectId = $subject['id'] ?? null;
            }

            self::$written = true;

            return ActivityLog::create([
                'user_id' => $user?->id,
                'user_name' => $user?->name ?? 'System',
                'action' => $action,
                'subject_type' => $subjectType,
                'subject_id' => $subjectId,
                'description' => mb_strimwidth($description, 0, 480, '…'),
                'meta' => $meta ?: null,
                'ip' => request()?->ip(),
            ]);
        } catch (\Throwable $e) {
            // logging must never break the request
            return null;
        }
    }
}
