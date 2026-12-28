<?php

namespace App\Modules\Billing\Services;

use App\Modules\Billing\Models\AbstractBill;

/**
 * Builds the "Top Sheet" for an abstract bill (RA bill) in the layout of the
 * reference image (round 3, item 18):
 *
 *   Header grid → WORK ORDER DETAILS → BILL DETAILS (Upto previous / Current /
 *   Cumulative) → RECOVERY OF ADVANCE & RETENTION (TOTAL B) → DEBIT DETAILS
 *   (TOTAL C) → NET CERTIFIED AMOUNT (A−B−C) → NET PAYABLE + words → note →
 *   CHECKED BY row.
 */
class TopsheetService
{
    public function build(AbstractBill $bill): array
    {
        $bill->loadMissing([
            'workOrder.project.tenant', 'workOrder.subproject', 'workOrder.vendor',
            'workOrder.billingCompany.client', 'workOrder.items', 'items.workOrderItem',
            'approvals.approver.designation', 'approvals.approver.role',
            'taxBills.approvals.approver.designation', 'taxBills.approvals.approver.role',
            'debitNote.lines', 'invoices', 'submitter', 'events.actor',
        ]);

        $wo = $bill->workOrder;
        $dn = $bill->debitNote;

        // Approved RA bills raised before this one on the same work order
        $previousBills = AbstractBill::with(['items', 'debitNote'])
            ->where('work_order_id', $wo->id)
            ->where('status', 'approved')
            ->where('id', '<', $bill->id)
            ->get();

        $prev = $this->columnFor($previousBills);
        $current = $this->columnFor(collect([$bill]));
        $cumulative = $this->columnFor($previousBills->concat([$bill]));

        $prevDebit = $this->debitColumnFor($previousBills);
        $curDebit = $this->debitColumnFor(collect([$bill]));
        $cumDebit = $this->debitColumnFor($previousBills->concat([$bill]));

        $col = fn (string $k, array $p, array $c, array $u) => [
            'previous' => round($p[$k], 2), 'current' => round($c[$k], 2), 'cumulative' => round($u[$k], 2),
        ];

        // Actual approvers: prefer latest Tax Bill approvals, fallback to Abstract approvals.
        // If more than 5 levels exist, display only the LAST 5; if 5 or fewer, display only actual levels.
        $latestTaxBill = $bill->relationLoaded('taxBills') ? $bill->taxBills->sortByDesc('id')->first() : null;
        $sourceApprovals = ($latestTaxBill && $latestTaxBill->approvals->isNotEmpty())
            ? $latestTaxBill->approvals
            : $bill->approvals;
        $checkedBy = $sourceApprovals
            ->sortBy('level')
            ->values()
            ->slice(-5)
            ->values()
            ->map(fn ($a) => [
                'level' => (int) $a->level,
                'name' => $a->approver?->name ?? 'Approver',
                'designation' => $a->approver?->designation?->name ?? null,
                'role' => $a->approver?->role?->name ?? null,
                'status' => $a->status,
                'acted_at' => $a->acted_at?->format('d M Y'),
                'signature_url' => $a->status === 'approved' ? $a->approver?->signature_url : null,
            ])
            ->all();

        $tenant = $wo->project?->tenant ?? null;
        if (! $tenant && $wo->project?->tenant_id) {
            $tenant = \App\Models\SaasTenant::find($wo->project->tenant_id);
        }
        $tsSettings = class_exists(\App\Modules\Settings\Services\SettingsStore::class)
            ? \App\Modules\Settings\Services\SettingsStore::topsheet()
            : [];

        return [
            'watermark' => [
                'company_name' => $tenant?->company_name ?: ($wo->billingCompany?->name ?? config('app.name')),
                'logo_url' => $tenant?->logo_url,
            ],
            'topsheet_settings' => $tsSettings,
            'checked_by' => $checkedBy,
            // ── Header grid (4-column label/value pairs) ──
            'header' => [
                'trade_firm_name' => $wo->billingCompany?->name ?? config('app.name'),
                'gstin_of_client' => $wo->billingCompany?->client?->gstin ?? $wo->billingCompany?->gstin,
                'name_of_project' => $wo->project?->name,
                'contractor_firm_name' => $wo->vendor?->name,
                'type_of_payment' => $wo->category,
                'gstin_of_contractor' => $wo->vendor?->gstin,
                'sub_project' => $wo->subproject?->name,
                'pan_of_contractor' => $wo->vendor?->pan,
                'work_category' => $wo->category_type,
                'contractors_number' => $wo->vendor?->phone,
                'ra_bill_no' => $bill->ra_no,
                'contractors_date' => optional($bill->created_at)->format('d M Y'),
                'bill_certification_date' => optional($bill->bill_date)->format('d M Y'),
                'client_name' => $wo->billingCompany?->client?->name ?? $wo->billingCompany?->name,
            ],

            // ── WORK ORDER DETAILS ──
            'work_order' => [
                'w_o_loi_order_no' => $wo->order_number,
                'wo_base_value' => (float) $wo->total_amount,
                'stage_description' => filled($dn?->stage_description) ? $dn->stage_description : ($wo->reference_number ?: $wo->category_type),
                'addition_of_taxes' => round($wo->items->sum(fn ($i) => (float) $i->amount * (float) $i->gst_percent / 100), 2),
                'bill_description' => filled($dn?->bill_description) ? $dn->bill_description : ($bill->remarks ?: 'RA Bill #'.$bill->ra_no),
                'wo_gross_value' => round((float) $wo->total_amount + $wo->items->sum(fn ($i) => (float) $i->amount * (float) $i->gst_percent / 100), 2),
            ],

            // ── BILL DETAILS (3 columns) ──
            'columns' => [
                'certified_bill' => $col('certified', $prev, $current, $cumulative),
                'cgst' => $col('cgst', $prev, $current, $cumulative),
                'sgst' => $col('sgst', $prev, $current, $cumulative),
                'release_of_hold' => $col('release_of_hold', $prev, $current, $cumulative),
                'gross_certified_a' => $col('gross', $prev, $current, $cumulative),
                // ── RECOVERY OF ADVANCE & RETENTION (TOTAL B) ──
                'advance_recovery' => $col('advance', $prev, $current, $cumulative),
                'retention' => $col('retention', $prev, $current, $cumulative),
                'hold' => $col('hold', $prev, $current, $cumulative),
                'total_b' => $col('total_b', $prev, $current, $cumulative),
            ],

            // ── DEBIT DETAILS (3 columns) ──
            'debit' => [
                'reason' => $bill->debitNote?->reason,
                'steel' => ['previous' => $prevDebit['steel'], 'current' => $curDebit['steel'], 'cumulative' => $cumDebit['steel']],
                'cement' => ['previous' => $prevDebit['cement'], 'current' => $curDebit['cement'], 'cumulative' => $cumDebit['cement']],
                'electricity' => ['previous' => $prevDebit['electricity'], 'current' => $curDebit['electricity'], 'cumulative' => $cumDebit['electricity']],
                'other' => ['previous' => $prevDebit['other'], 'current' => $curDebit['other'], 'cumulative' => $cumDebit['other']],
                'total_c' => ['previous' => $prevDebit['total'], 'current' => $curDebit['total'], 'cumulative' => $cumDebit['total']],
            ],

            // ── NET CERTIFIED AMOUNT (A − B − C) per column ──
            'net_certified' => $col('net', $prev, $current, $cumulative),

            // ── NET PAYABLE AMOUNT (current column) + words ──
            'net' => $col('net', $prev, $current, $cumulative),
            'net_payable_amount' => round((float) $bill->net_payable, 2),
            'amount_in_words' => $this->inWords((float) $bill->net_payable),
            'note' => filled($tsSettings['footer_note'] ?? null) ? $tsSettings['footer_note'] : 'ACCOUNTS DEPARTMENT TO CHECK STATUTORY REQUIREMENT',

            // ── Supporting detail (not printed on the top sheet itself) ──
            'items' => $bill->items->map(fn ($it) => [
                'id' => $it->id,
                'sr_no' => $it->workOrderItem?->sr_no,
                'wbs_code' => $it->workOrderItem?->wbs_code,
                'description' => $it->workOrderItem?->description,
                'unit' => $it->workOrderItem?->unit,
                'boq_qty' => (float) $it->workOrderItem?->quantity,
                'prev_qty' => (float) $it->prev_qty,
                'qty' => (float) $it->qty,
                'rate' => (float) $it->rate,
                'amount' => (float) $it->amount,
                'gst_percent' => (float) $it->gst_percent,
                'gst_amount' => (float) $it->gst_amount,
                'retention_percent' => (float) $it->retention_percent,
                'retention_amount' => (float) $it->retention_amount,
                'total' => (float) $it->total,
            ]),
            'approvals' => $bill->approvals->map(fn ($a) => [
                'level' => $a->level,
                'approver' => $a->approver?->name,
                'status' => $a->status,
                'remarks' => $a->remarks,
                'acted_at' => optional($a->acted_at)->format('d M Y H:i'),
            ]),
            'invoices' => $bill->invoices->map(fn ($i) => [
                'invoice_number' => $i->invoice_number,
                'invoice_date' => optional($i->invoice_date)->format('d M Y'),
                'taxable_amount' => (float) $i->taxable_amount,
                'gst_amount' => (float) $i->gst_amount,
                'total_amount' => (float) $i->total_amount,
                'status' => $i->status,
            ]),
            'meta' => [
                'status' => $bill->status,
                'abstract_number' => $bill->abstract_number,
                'work_order_no' => $wo->order_number,
                'vendor' => $wo->vendor?->name,
                'project' => $wo->project?->name,
                'subproject' => $wo->subproject?->name,
                'bill_id' => $bill->id,
            ],
        ];
    }

    /** Collapse a set of abstracts into one column of totals. */
    private function columnFor($bills): array
    {
        $certified = $gst = $retention = $advance = $hold = $debit = 0.0;
        foreach ($bills as $b) {
            foreach ($b->items as $it) {
                $certified += (float) $it->amount;
                $gst += (float) $it->gst_amount;
                $retention += (float) $it->retention_amount;
            }
            $advance += (float) $b->advance_recovery;
            $hold += (float) $b->hold_amount;
            $debit += (float) ($b->debitNote?->total ?? 0);
        }
        $gross = $certified + $gst;
        $totalB = $advance + $retention + $hold;
        $cgst = round($gst / 2, 2);

        return [
            'certified' => round($certified, 2),
            'gst' => round($gst, 2),
            'cgst' => $cgst,
            'sgst' => round($gst - $cgst, 2),
            'gross' => round($gross, 2),
            'release_of_hold' => 0.0,
            'advance' => round($advance, 2),
            'retention' => round($retention, 2),
            'hold' => round($hold, 2),
            'total_b' => round($totalB, 2),
            'debit' => round($debit, 2),
            'net' => round($gross - $totalB - $debit, 2),
        ];
    }

    /** Debit note heads collapsed for one column. */
    private function debitColumnFor($bills): array
    {
        $out = ['steel' => 0.0, 'cement' => 0.0, 'electricity' => 0.0, 'other' => 0.0, 'total' => 0.0];
        foreach ($bills as $b) {
            $dn = $b->debitNote;
            if (! $dn) {
                continue;
            }
            $out['steel'] += (float) $dn->steel;
            $out['cement'] += (float) $dn->cement;
            $out['electricity'] += (float) $dn->electricity;
            $out['other'] += (float) $dn->other;
            $out['total'] += (float) $dn->total;
        }

        return array_map(fn ($v) => round($v, 2), $out);
    }

    /** Convert a number to Indian-system words (crore / lakh / thousand). */
    public function inWords(float $number): string
    {
        $n = (int) round(abs($number));
        if ($n === 0) {
            return 'Zero';
        }
        $crore = intdiv($n, 10000000); $n %= 10000000;
        $lakh = intdiv($n, 100000); $n %= 100000;
        $thousand = intdiv($n, 1000); $n %= 1000;
        $hundred = intdiv($n, 100); $n %= 100;

        $parts = [];
        if ($crore) $parts[] = $this->twoDigits($crore).' Crore';
        if ($lakh) $parts[] = $this->twoDigits($lakh).' Lakh';
        if ($thousand) $parts[] = $this->twoDigits($thousand).' Thousand';
        if ($hundred) $parts[] = $this->twoDigits($hundred).' Hundred';
        if ($n) $parts[] = $this->twoDigits($n);

        return implode(' ', $parts);
    }

    private function twoDigits(int $n): string
    {
        $ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
            'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
        $tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
        if ($n < 20) return $ones[$n];
        return trim($tens[intdiv($n, 10)].' '.($n % 10 ? $ones[$n % 10] : ''));
    }
}
