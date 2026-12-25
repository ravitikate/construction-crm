<?php

namespace App\Modules\Billing\Services;

use App\Modules\Billing\Models\AbstractApproval;
use App\Modules\Billing\Models\AbstractBill;
use App\Modules\Billing\Models\AbstractBillItem;
use App\Modules\Billing\Models\BillEvent;
use App\Modules\Billing\Models\BillHold;
use App\Modules\Billing\Models\BillMessage;
use App\Modules\Billing\Models\DebitNote;
use App\Modules\Billing\Models\DebitNoteLine;
use App\Models\User;
use App\Modules\Billing\Models\WorkOrder;
use App\Services\ActivityLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;
use App\Modules\Billing\Models\ApprovalFlow;
use App\Modules\Billing\Models\Invoice;
use App\Modules\Billing\Models\TaxBill;
use App\Modules\Billing\Models\TaxBillApproval;

class BillingService
{
    private array $approvalFlowCache = [];

    public function __construct(private NotificationService $notifier) {}

    public function canApprove(AbstractBill $bill, User $actor, ?AbstractApproval $pending = null): bool
    {
        if ($bill->status !== 'in_approval') {
            return false;
        }

        $pending ??= $bill->approvals()->where('status', 'pending')->orderBy('level')->first();
        if (! $pending) {
            return false;
        }
        if ($actor->isAdmin() || (int) $pending->approver_id === (int) $actor->id) {
            return true;
        }

        $flow = $this->approvalFlowFor($bill->workOrder);

        return $flow?->levels->contains(fn ($level) => (int) $level->user_id === (int) $actor->id && (int) $level->level > (int) $pending->level) ?? false;
    }

    private function approvalFlowFor(WorkOrder $workOrder): ?ApprovalFlow
    {
        $key = "{$workOrder->project_id}:".($workOrder->subproject_id ?? 'none');
        if (! array_key_exists($key, $this->approvalFlowCache)) {
            $this->approvalFlowCache[$key] = ApprovalFlow::with('levels.user')
                ->where('project_id', $workOrder->project_id)
                ->where(fn ($query) => $query->where('subproject_id', $workOrder->subproject_id)->orWhereNull('subproject_id'))
                ->orderByRaw('subproject_id IS NULL')
                ->first();
        }

        return $this->approvalFlowCache[$key];
    }

    /**
     * Create (or replace) a draft abstract bill for a work order.
     * $rows: [work_order_item_id => qty, ...] — vendor directly enters quantity.
     */
    public function saveDraft(WorkOrder $wo, array $rows, User $actor, ?string $billDate = null, ?string $remarks = null): AbstractBill
    {
        return DB::transaction(function () use ($wo, $rows, $actor, $billDate, $remarks) {
            $wo = WorkOrder::query()->lockForUpdate()->findOrFail($wo->id);
            if ($wo->status !== 'validated') {
                $message = $wo->status === 'closed'
                    ? 'This work order is closed; new abstracts cannot be created.'
                    : 'Work order must be validated before raising a bill.';
                throw ValidationException::withMessages(['work_order' => $message]);
            }
            if ($wo->expected_date && $wo->expected_date->lt(now()->startOfDay())) {
                throw ValidationException::withMessages([
                    'work_order' => sprintf(
                        'Expected date (%s) has passed. Raise a date extension request and get it approved before creating a new abstract.',
                        $wo->expected_date->format('d M Y')
                    ),
                ]);
            }

            $wo->load('items');
            $items = $wo->items->keyBy('id');

            $bill = AbstractBill::create([
                'abstract_number' => $this->nextAbstractNumber($wo),
                'work_order_id' => $wo->id,
                'ra_no' => $wo->nextRaNumber(),
                'bill_date' => $billDate ?: now()->toDateString(),
                'status' => 'draft',
                'submitted_by' => $actor->id,
                'remarks' => $remarks,
            ]);

            $totals = $this->writeItems($bill, $items, $rows, $wo);

            $bill->update($totals);

            BillEvent::create([
                'abstract_bill_id' => $bill->id, 'action' => 'created',
                'description' => "Abstract {$bill->abstract_number} created by {$actor->name}",
                'actor_id' => $actor->id,
            ]);
            ActivityLogger::log('bill.created', "Abstract {$bill->abstract_number} (RA-{$bill->ra_no}) created by {$actor->name}", $bill);

            return $bill->fresh(['items.workOrderItem']);
        });
    }

    /** Recompute + overwrite items of a draft abstract (vendor edits quantities). */
    public function updateDraft(AbstractBill $bill, array $rows, User $actor): AbstractBill
    {
        if ($bill->status !== 'draft') {
            throw ValidationException::withMessages(['status' => 'Only draft abstracts can be edited.']);
        }

        return DB::transaction(function () use ($bill, $rows, $actor) {
            $bill->items()->delete();
            $wo = $bill->workOrder()->with('items')->first();
            $items = $wo->items->keyBy('id');
            $totals = $this->writeItems($bill, $items, $rows, $wo, $bill->id);
            $bill->update($totals);
            return $bill->fresh(['items.workOrderItem']);
        });
    }

    /** Build items + totals from [item_id => qty]. */
    private function writeItems(AbstractBill $bill, $items, array $rows, WorkOrder $wo, ?int $excludeBillId = null): array
    {
        $totalAmount = 0.0; $totalGst = 0.0; $totalRetention = 0.0;

        foreach ($rows as $itemId => $qty) {
            $qty = (float) $qty;
            if ($qty <= 0 || ! isset($items[$itemId])) {
                continue;
            }
            $item = $items[$itemId];

            // Already-certified previous quantity (approved bills only)
            $prevQty = (float) $item->billItems()
                ->whereHas('abstract', fn ($q) => $q->where('status', 'approved'))
                ->sum('qty');

            $remaining = (float) $item->quantity - $prevQty;
            if ($qty > $remaining + 0.0001) {
                throw ValidationException::withMessages([
                    "items.{$itemId}" => "Quantities exceed the BOQ for {$item->wbs_code} — remaining {$remaining} {$item->unit}.",
                ]);
            }

            $amount = round($qty * (float) $item->rate, 2);
            $gstAmount = round($amount * (float) $item->gst_percent / 100, 2);
            $retentionAmount = round($amount * (float) $item->retention_percent / 100, 2);
            $lineTotal = round($amount + $gstAmount - $retentionAmount, 2);

            AbstractBillItem::create([
                'abstract_bill_id' => $bill->id,
                'work_order_item_id' => $itemId,
                'prev_qty' => $prevQty,
                'qty' => $qty,
                'rate' => $item->rate,
                'amount' => $amount,
                'gst_percent' => $item->gst_percent,
                'gst_amount' => $gstAmount,
                'retention_percent' => $item->retention_percent,
                'retention_amount' => $retentionAmount,
                'total' => $lineTotal,
            ]);

            $totalAmount += $amount;
            $totalGst += $gstAmount;
            $totalRetention += $retentionAmount;
        }

        if ($totalAmount <= 0) {
            throw ValidationException::withMessages(['items' => 'Enter at least one quantity greater than zero.']);
        }

        $gross = round($totalAmount + $totalGst, 2);
        $net = round($gross - $totalRetention, 2);

        return [
            'total_amount' => round($totalAmount, 2),
            'gst_amount' => round($totalGst, 2),
            'gross_amount' => $gross,
            'retention_amount' => round($totalRetention, 2),
            'net_payable' => $net,
        ];
    }

    private function nextAbstractNumber(WorkOrder $wo): string
    {
        $count = AbstractBill::where('work_order_id', $wo->id)->count() + 1;
        return sprintf('%s/ABS/%02d', $wo->order_number, $count);
    }

    /**
     * Submit draft → create the approval chain from the flow that applies
     * (subproject-specific flow wins, else the project-level flow).
     */
    public function submit(AbstractBill $bill, User $actor): AbstractBill
    {
        if ($bill->status !== 'draft') {
            throw ValidationException::withMessages(['status' => 'Only a draft can be submitted.']);
        }

        $wo = $bill->workOrder()->with('subproject')->first();
        $flow = $this->approvalFlowFor($wo);

        if ($flow && ! $flow->approval_required) {
            return DB::transaction(function () use ($bill, $actor) {
                $bill->approvals()->delete();
                $bill->update([
                    'status' => 'abstract_approved',
                    'current_level' => 0,
                    'submitted_by' => $actor->id,
                    'submitted_at' => now(),
                ]);
                BillEvent::create([
                    'abstract_bill_id' => $bill->id, 'action' => 'approved',
                    'description' => "Approval skipped (not required for this project/tower) — auto-approved on submit by {$actor->name}",
                    'actor_id' => $actor->id,
                ]);
                ActivityLogger::log('abstract.approved', "Abstract {$bill->abstract_number} auto-approved (approval skipped) by {$actor->name}", $bill);
                return $bill->fresh(['approvals.approver', 'items.workOrderItem']);
            });
        }

        if (! $flow || $flow->levels->isEmpty()) {
            throw ValidationException::withMessages(['approval_flow' => 'No approval sequence is configured for this project/subproject. Ask the admin to set it up.']);
        }

        return DB::transaction(function () use ($bill, $flow, $actor) {
            // Abstract stage deliberately has one approval only (the first configured authority).
            $bill->approvals()->delete();
            $lvl = $flow->levels->first();
            AbstractApproval::create([
                'abstract_bill_id' => $bill->id,
                'level' => (int) $lvl->level,
                'approver_id' => $lvl->user_id,
                'status' => 'pending',
                'due_at' => $lvl->time_unit === 'hours' ? now()->addHours((int) $lvl->time_limit) : now()->addDays((int) $lvl->time_limit),
            ]);

            $bill->update([
                'status' => 'in_approval',
                'current_level' => (int) $flow->levels->first()->level,
                'submitted_by' => $actor->id,
                'submitted_at' => now(),
            ]);

            BillEvent::create([
                'abstract_bill_id' => $bill->id, 'action' => 'submitted',
                'description' => "Abstract submitted for approval by {$actor->name} — one approval level",
                'actor_id' => $actor->id,
            ]);
            ActivityLogger::log('bill.submitted', "Abstract {$bill->abstract_number} submitted for one-step approval by {$actor->name}", $bill);

            $bill->refresh();
            $this->notifier->notifyBill($bill, 'submitted');

            return $bill->fresh(['approvals.approver', 'items.workOrderItem']);
        });
    }

    /**
     * Approve or reject the current pending level.
     * Returns the updated bill. When the last level approves → status = approved.
     */
    public function act(AbstractBill $bill, User $actor, string $decision, ?string $remarks = null): AbstractBill
    {
        if ($bill->status !== 'in_approval') {
            throw ValidationException::withMessages(['status' => 'This bill is not awaiting approval.']);
        }

        $pending = $bill->approvals()->where('status', 'pending')->orderBy('level')->first();
        if (! $pending) {
            throw ValidationException::withMessages(['status' => 'No pending approval level found.']);
        }
        $overrideLevel = null;
        if ((int) $pending->approver_id !== (int) $actor->id && ! $actor->isAdmin()) {
            $flow = $this->approvalFlowFor($bill->workOrder);
            $overrideLevel = $flow?->levels->first(fn ($level) => (int) $level->user_id === (int) $actor->id && (int) $level->level > (int) $pending->level);
            if (! $overrideLevel) {
                throw ValidationException::withMessages(['approver' => 'You are not assigned to this approval flow.']);
            }
        }
        if ($decision === 'reject' && trim((string) $remarks) === '') {
            throw ValidationException::withMessages(['remarks' => 'A rejection reason is required.']);
        }

        return DB::transaction(function () use ($bill, $pending, $overrideLevel, $actor, $decision, $remarks) {
            if ($overrideLevel) {
                $pending->update([
                    'status' => 'skipped',
                    'remarks' => "Skipped by Level {$overrideLevel->level} approver {$actor->name} during emergency override.",
                    'acted_at' => now(),
                ]);
                $approval = AbstractApproval::create([
                    'abstract_bill_id' => $bill->id,
                    'level' => $overrideLevel->level,
                    'approver_id' => $actor->id,
                    'status' => 'pending',
                ]);
            } else {
                $approval = $pending;
            }

            $approval->update([
                'status' => $decision === 'approve' ? 'approved' : 'rejected',
                'remarks' => $remarks,
                'acted_at' => now(),
            ]);

            if ($decision === 'approve') {
                $next = $bill->approvals()->where('status', 'pending')->orderBy('level')->first();
                if ($next) {
                    $bill->update(['current_level' => $next->level]);
                    BillEvent::create([
                        'abstract_bill_id' => $bill->id, 'action' => 'approved_level',
                        'description' => "Level {$approval->level} approved by {$actor->name}".($remarks ? " — {$remarks}" : ''),
                        'actor_id' => $actor->id,
                    ]);
                    ActivityLogger::log('bill.approved_level', "Abstract {$bill->abstract_number}: level {$approval->level} approved by {$actor->name}", $bill, ['level' => $approval->level]);
                    $bill->refresh();
                    $this->notifier->notifyBill($bill, 'approved', ['actor' => $actor->name]);
                } else {
                    $bill->update(['status' => 'abstract_approved', 'current_level' => $approval->level]);
                    BillEvent::create([
                        'abstract_bill_id' => $bill->id, 'action' => 'approved',
                        'description' => "Abstract approved by {$actor->name}; awaiting vendor tax invoice".($remarks ? " — {$remarks}" : ''),
                        'actor_id' => $actor->id,
                    ]);
                    ActivityLogger::log('abstract.approved', "Abstract {$bill->abstract_number} approved by {$actor->name}", $bill);
                    $bill->refresh();
                    $this->notifier->notifyBill($bill, 'approved', ['actor' => $actor->name, 'remarks' => 'Abstract approved. Vendor may submit the tax invoice.']);
                }
            } else {
                $bill->update(['status' => 'rejected']);
                BillEvent::create([
                    'abstract_bill_id' => $bill->id, 'action' => 'rejected',
                    'description' => "Rejected at level {$approval->level} by {$actor->name}".($remarks ? " — {$remarks}" : ''),
                    'actor_id' => $actor->id,
                ]);
                ActivityLogger::log('bill.rejected', "Abstract {$bill->abstract_number} rejected at level {$approval->level} by {$actor->name}: {$remarks}", $bill, ['level' => $approval->level, 'reason' => $remarks]);
                $bill->refresh();
                $this->notifier->notifyBill($bill, 'rejected', ['remarks' => $remarks]);
            }

            return $bill->fresh(['approvals.approver', 'items.workOrderItem']);
        });
    }

    /**
     * Approver adds a debit note against the abstract (reduces net payable).
     * Full detail form: hold bill amount, advance recovery, steel, cement,
     * electricity, other debits, safety/quality debits, housekeeping, poor
     * performance, stage & bill description, plus custom heads from Settings.
     */
    public function saveDebit(AbstractBill $bill, array $data, User $actor): DebitNote
    {
        $num = fn ($k) => round((float) ($data[$k] ?? 0), 2);
        $lines = collect($data['lines'] ?? [])
            ->filter(fn ($l) => ! empty($l['head']) && (float) ($l['amount'] ?? 0) > 0)
            ->map(fn ($l) => ['head' => trim((string) $l['head']), 'amount' => round((float) $l['amount'], 2)])
            ->values()->all();
        $linesTotal = array_sum(array_column($lines, 'amount'));

        $hold = $num('hold_bill_amount');
        $advance = $num('advance_recovery');
        $debitOnly = $num('steel') + $num('cement') + $num('electricity') + $num('other')
            + $num('safety_debit') + $num('quality_debit') + $num('housekeeping') + $num('poor_performance')
            + $linesTotal;
        $total = round($debitOnly, 2);

        $debit = DebitNote::updateOrCreate(
            ['abstract_bill_id' => $bill->id],
            [
                'reason' => $data['reason'] ?? null,
                'steel' => $num('steel'), 'cement' => $num('cement'),
                'electricity' => $num('electricity'), 'other' => $num('other'),
                'hold_bill_amount' => $hold, 'advance_recovery' => $advance,
                'safety_debit' => $num('safety_debit'), 'quality_debit' => $num('quality_debit'),
                'housekeeping' => $num('housekeeping'), 'poor_performance' => $num('poor_performance'),
                'stage_description' => $data['stage_description'] ?? null,
                'bill_description' => $data['bill_description'] ?? null,
                'total' => $total, 'created_by' => $actor->id,
            ]
        );
        $debit->lines()->delete();
        foreach ($lines as $l) {
            DebitNoteLine::create(['debit_note_id' => $debit->id] + $l);
        }

        // Hold: replace unreleased hold rows with one row for the current hold amount
        $bill->holds()->whereNull('released_at')->delete();
        if ($hold > 0) {
            BillHold::create([
                'abstract_bill_id' => $bill->id, 'amount' => $hold,
                'reason' => $data['reason'] ?? 'Hold bill amount', 'created_by' => $actor->id,
            ]);
        }

        $this->recomputeNet($bill, $debit->fresh('lines'));

        BillEvent::create([
            'abstract_bill_id' => $bill->id, 'action' => 'debit_note',
            'description' => "Debit note of ₹ ".number_format($total, 2)." added by {$actor->name}".(($data['reason'] ?? null) ? ' — '.$data['reason'] : ''),
            'actor_id' => $actor->id,
        ]);
        ActivityLogger::log('bill.debit_note', "Debit note ₹ ".number_format($total, 2)." on abstract {$bill->abstract_number} by {$actor->name}", $bill, ['total' => $total]);

        return $debit;
    }

    /** Delete the debit note on a bill and restore net payable. */
    public function deleteDebit(AbstractBill $bill, User $actor): void
    {
        $debit = $bill->debitNote()->with('lines')->first();
        if (! $debit) {
            return;
        }

        $oldTotal = (float) $debit->total;
        $debit->lines()->delete();
        $debit->delete();

        $bill->holds()->whereNull('released_at')->delete();
        $bill->update(['advance_recovery' => 0]);
        $this->recomputeNet($bill, null);

        BillEvent::create([
            'abstract_bill_id' => $bill->id,
            'action' => 'debit_note_deleted',
            'description' => "Debit note of ₹ ".number_format($oldTotal, 2)." deleted by {$actor->name}",
            'actor_id' => $actor->id,
        ]);
        ActivityLogger::log('bill.debit_note_deleted', "Debit note ₹ ".number_format($oldTotal, 2)." deleted on abstract {$bill->abstract_number} by {$actor->name}", $bill, ['total' => $oldTotal]);
    }

    /** Recompute net payable from gross, advance, retention, hold and debit totals. */
    public function recomputeNet(AbstractBill $bill, ?DebitNote $debit = null): void
    {
        $debit ??= $bill->debitNote()->with('lines')->first();
        $debitTotal = (float) ($debit?->total ?? 0);
        $advance = (float) ($debit?->advance_recovery ?? $bill->advance_recovery);
        $hold = (float) $bill->holds()->whereNull('released_at')->sum('amount');

        $net = round((float) $bill->gross_amount - $advance - (float) $bill->retention_amount - $hold - $debitTotal, 2);
        $bill->update([
            'debit_amount' => $debitTotal,
            'advance_recovery' => $advance,
            'hold_amount' => $hold,
            'net_payable' => $net,
        ]);
    }

    /** Release a hold on a bill → increases net payable. */
    public function releaseHold(AbstractBill $bill, BillHold $hold, User $actor): AbstractBill
    {
        if ($hold->abstract_bill_id !== $bill->id) {
            throw ValidationException::withMessages(['hold' => 'This hold does not belong to the bill.']);
        }
        if ($hold->released_at) {
            throw ValidationException::withMessages(['hold' => 'This hold was already released.']);
        }

        $hold->update(['released_at' => now(), 'released_by' => $actor->id]);
        $this->recomputeNet($bill);

        BillEvent::create([
            'abstract_bill_id' => $bill->id, 'action' => 'hold_released',
            'description' => "Hold of ₹ ".number_format((float) $hold->amount, 2)." released by {$actor->name}",
            'actor_id' => $actor->id,
        ]);
        ActivityLogger::log('bill.hold_released', "Hold ₹ ".number_format((float) $hold->amount, 2)." released on {$bill->abstract_number} by {$actor->name}", $bill);

        return $bill->fresh();
    }

    /** Vendor submits the tax invoice after the abstract is fully approved. */
    public function submitInvoice(AbstractBill $bill, array $data, User $actor): Invoice
    {
        if ($bill->status !== 'abstract_approved') {
            throw ValidationException::withMessages(['status' => 'Tax invoice can only be submitted after the single abstract approval.']);
        }

        $invoice = $bill->invoices()->create([
            'invoice_number' => $data['invoice_number'],
            'invoice_date' => $data['invoice_date'] ?? now()->toDateString(),
            'taxable_amount' => $data['taxable_amount'] ?? $bill->total_amount,
            'gst_amount' => $data['gst_amount'] ?? $bill->gst_amount,
            'total_amount' => ($data['taxable_amount'] ?? $bill->total_amount) + ($data['gst_amount'] ?? $bill->gst_amount),
            'file_path' => $data['file_path'] ?? null,
            'status' => 'submitted',
            'submitted_by' => $actor->id,
        ]);

        // Persist a separate Bill record; it remains independent from its Abstract.
        $wo = $bill->workOrder;
        $flow = ApprovalFlow::with('levels')->where('project_id', $wo->project_id)
            ->where(fn ($q) => $q->where('subproject_id', $wo->subproject_id)->orWhereNull('subproject_id'))
            ->orderByRaw('subproject_id IS NULL')->first();
        $skipApproval = $flow && ! $flow->approval_required;
        if (! $skipApproval && (! $flow || $flow->levels->isEmpty())) {
            throw ValidationException::withMessages(['approval_flow' => 'No approval sequence is configured for this project/subproject. Ask the admin to set it up.']);
        }
        $existingTaxBill = TaxBill::where('abstract_bill_id', $bill->id)->first();
        $taxBill = TaxBill::updateOrCreate(
            ['abstract_bill_id' => $bill->id],
            ['bill_number' => $existingTaxBill?->bill_number ?? $bill->abstract_number.'/BILL',
             'invoice_number' => $invoice->invoice_number, 'invoice_date' => $invoice->invoice_date,
             'taxable_amount' => $invoice->taxable_amount, 'gst_amount' => $invoice->gst_amount,
             'total_amount' => $invoice->total_amount, 'status' => $skipApproval ? 'approved' : 'in_approval',
             'current_level' => $skipApproval ? 0 : $flow?->levels->first()?->level,
             'submitted_by' => $actor->id, 'submitted_at' => now()]
        );
        $taxBill->approvals()->delete();
        if (! $skipApproval && $flow) {
            foreach ($flow->levels as $level) {
                TaxBillApproval::create(['tax_bill_id' => $taxBill->id, 'level' => $level->level, 'approver_id' => $level->user_id, 'status' => 'pending']);
            }
        }
        $bill->update(['status' => $skipApproval ? 'approved' : 'bill_in_approval']);

        BillEvent::create([
            'abstract_bill_id' => $bill->id, 'action' => $existingTaxBill ? 'invoice_resubmitted' : 'invoice_submitted',
            'description' => "Tax invoice {$invoice->invoice_number} ".($existingTaxBill ? 'resubmitted' : 'submitted')." by {$actor->name}",
            'actor_id' => $actor->id,
        ]);
        ActivityLogger::log($existingTaxBill ? 'bill.invoice_resubmitted' : 'bill.invoice_submitted', "Tax invoice {$invoice->invoice_number} ".($existingTaxBill ? 'resubmitted' : 'submitted')." on {$bill->abstract_number} by {$actor->name}", $bill);

        $bill->refresh();
        $this->notifier->notifyBill($bill, 'invoice_submitted');

        return $invoice;
    }

    /**
     * Observation / chat message on a bill (both approver and vendor side).
     * kind = message (chat) | observation (raised observation, needs attention).
     */
    public function addMessage(AbstractBill $bill, User $actor, string $body, string $kind = 'message', string $scope = 'abstract'): BillMessage
    {
        $kind = in_array($kind, ['message', 'observation'], true) ? $kind : 'message';
        $scope = in_array($scope, ['abstract', 'bill'], true) ? $scope : 'abstract';

        $msg = BillMessage::create([
            'abstract_bill_id' => $bill->id,
            'sender_id' => $actor->id,
            'body' => $body,
            'kind' => $kind,
            'scope' => $scope,
        ]);

        BillEvent::create([
            'abstract_bill_id' => $bill->id, 'action' => $kind === 'observation' ? 'observation' : 'message',
            'description' => sprintf('[%s] %s: %s', $scope === 'bill' ? 'Bill' : 'Abstract', $actor->name, mb_strimwidth($body, 0, 120, '…')),
            'actor_id' => $actor->id,
        ]);
        ActivityLogger::log(
            $kind === 'observation' ? 'bill.observation_raised' : 'bill.message_sent',
            ($kind === 'observation' ? 'Observation raised' : 'Message sent')." on {$bill->abstract_number} by {$actor->name}: ".mb_strimwidth($body, 0, 80, '…'),
            $bill
        );

        $this->notifier->notifyBill($bill, $kind, ['comment' => $body]);

        return $msg;
    }
}
