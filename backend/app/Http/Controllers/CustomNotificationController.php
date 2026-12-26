<?php

namespace App\Http\Controllers;

use App\Models\CustomNotification;
use App\Models\Department;
use App\Models\Designation;
use App\Models\Role;
use App\Models\User;
use App\Modules\Billing\Models\NotificationLog;
use App\Services\ActivityLogger;
use Illuminate\Http\Request;

class CustomNotificationController extends Controller
{
    public function index()
    {
        $roles = Role::orderBy('name')->get(['id', 'name']);
        $departments = Department::orderBy('name')->get(['id', 'name']);
        $designations = Designation::orderBy('name')->get(['id', 'name']);

        $roleMap = $roles->pluck('name', 'id');
        $deptMap = $departments->pluck('name', 'id');
        $desigMap = $designations->pluck('name', 'id');

        $rows = CustomNotification::with('sender:id,name')
            ->latest('id')
            ->limit(100)
            ->get()
            ->map(fn ($n) => [
                'id' => $n->id,
                'title' => $n->title,
                'body' => $n->body,
                'priority' => $n->priority,
                'send_to_admin' => (bool) $n->send_to_admin,
                'roles' => collect($n->role_ids ?? [])->map(fn ($id) => $roleMap[$id] ?? null)->filter()->values(),
                'departments' => collect($n->department_ids ?? [])->map(fn ($id) => $deptMap[$id] ?? null)->filter()->values(),
                'designations' => collect($n->designation_ids ?? [])->map(fn ($id) => $desigMap[$id] ?? null)->filter()->values(),
                'recipients_count' => (int) $n->recipients_count,
                'sender' => $n->sender?->name ?? 'System',
                'created_at' => $n->created_at?->toDateTimeString(),
            ]);

        return response()->json([
            'notifications' => $rows,
            'roles' => $roles,
            'departments' => $departments,
            'designations' => $designations,
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'title' => 'required|string|max:180',
            'body' => 'required|string|max:2000',
            'priority' => 'nullable|in:info,warning,urgent',
            'send_to_admin' => 'nullable|boolean',
            'role_ids' => 'nullable|array',
            'role_ids.*' => 'integer|exists:roles,id',
            'department_ids' => 'nullable|array',
            'department_ids.*' => 'integer|exists:departments,id',
            'designation_ids' => 'nullable|array',
            'designation_ids.*' => 'integer|exists:designations,id',
        ]);

        $sendToAdmin = ! empty($data['send_to_admin']);
        $roleIds = array_values(array_unique($data['role_ids'] ?? []));
        $deptIds = array_values(array_unique($data['department_ids'] ?? []));
        $desigIds = array_values(array_unique($data['designation_ids'] ?? []));

        if (! $sendToAdmin && empty($roleIds) && empty($deptIds) && empty($desigIds)) {
            return response()->json([
                'message' => 'Select at least one target: Admin, Role, Department, or Designation.',
            ], 422);
        }

        $authUser = $request->user();
        $recipients = User::query()
            ->when($authUser && ! $authUser->isSuperAdmin() && $authUser->tenant_id, fn ($q) => $q->where('tenant_id', $authUser->tenant_id))
            ->where(function ($q) {
                $q->where('is_active', true)->orWhereNull('is_active');
            })
            ->where(function ($q) use ($sendToAdmin, $roleIds, $deptIds, $desigIds) {
                if ($sendToAdmin) {
                    $q->orWhere('user_type', 'admin')
                        ->orWhereHas('role', fn ($r) => $r->where('slug', 'super-admin'));
                }
                if (! empty($roleIds)) {
                    $q->orWhereIn('role_id', $roleIds);
                }
                if (! empty($deptIds)) {
                    $q->orWhereIn('department_id', $deptIds);
                }
                if (! empty($desigIds)) {
                    $q->orWhereIn('designation_id', $desigIds);
                }
            })
            ->get(['id', 'email', 'name']);

        $priority = $data['priority'] ?? 'info';
        $prefix = $priority === 'urgent' ? '[URGENT] ' : ($priority === 'warning' ? '[IMPORTANT] ' : '');

        $record = CustomNotification::create([
            'title' => $data['title'],
            'body' => $data['body'],
            'priority' => $priority,
            'send_to_admin' => $sendToAdmin,
            'role_ids' => $roleIds,
            'department_ids' => $deptIds,
            'designation_ids' => $desigIds,
            'recipients_count' => $recipients->count(),
            'sent_by' => $request->user()->id,
        ]);

        if (class_exists(NotificationLog::class)) {
            foreach ($recipients as $user) {
                NotificationLog::create([
                    'user_id' => $user->id,
                    'channel' => 'in_app',
                    'to_address' => $user->email ?: $user->name,
                    'subject' => $prefix.$data['title'],
                    'body' => $data['body'],
                    'status' => 'sent',
                ]);
            }
        }

        ActivityLogger::log(
            'custom_notification.sent',
            "Custom notification '{$record->title}' sent to {$recipients->count()} user(s)",
            $record,
            ['recipients_count' => $recipients->count(), 'priority' => $priority]
        );

        return response()->json([
            'message' => "Notification sent to {$recipients->count()} recipient(s).",
            'id' => $record->id,
            'recipients_count' => $recipients->count(),
        ], 201);
    }

    public function destroy(CustomNotification $customNotification)
    {
        $title = $customNotification->title;
        $customNotification->delete();
        ActivityLogger::log('custom_notification.deleted', "Custom notification '{$title}' deleted");
        return response()->json(['message' => 'Deleted']);
    }
}
