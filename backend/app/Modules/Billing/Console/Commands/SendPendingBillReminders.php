<?php

namespace App\Modules\Billing\Console\Commands;

use App\Modules\Billing\Models\AbstractApproval;
use App\Modules\Billing\Services\NotificationService;
use Illuminate\Console\Command;

/** Send automatic reminders for approval levels overdue by at least two days. */
class SendPendingBillReminders extends Command
{
    protected $signature = 'billing:send-pending-reminders';
    protected $description = 'Send email reminders for bills pending with an approver for two or more days';

    public function handle(NotificationService $notifications): int
    {
        $approvals = AbstractApproval::with('abstract.workOrder.project', 'abstract.workOrder.subproject', 'abstract.workOrder.vendor', 'approver')
            ->where('status', 'pending')
            ->whereNotNull('due_at')->where('due_at', '<=', now())
            ->where('created_at', '<=', now()->subDays(2))
            ->where(fn ($q) => $q->whereNull('last_reminder_at')->orWhere('last_reminder_at', '<=', now()->subDays(2)))
            ->get();
        foreach ($approvals as $approval) {
            $bill = $approval->abstract;
            if (!$bill || $bill->status !== 'in_approval' || !$approval->approver) continue;
            $notifications->notifyBill($bill, 'pending_reminder', ['user' => $approval->approver, 'days_pending' => $approval->created_at?->diffInDays(now()) ?? 2]);
            $approval->update(['last_reminder_at' => now()]);
        }
        $this->info('Sent '.$approvals->count().' pending reminder(s).');
        return self::SUCCESS;
    }
}
