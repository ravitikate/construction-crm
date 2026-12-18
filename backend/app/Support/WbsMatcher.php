<?php

namespace App\Support;

/**
 * WBS hierarchy rule for work orders / purchase orders.
 *
 * A budget carries head-level WBS codes (e.g. `PLN-0001-Bldg-1`). A work order
 * (or PO) may only use sub-codes of a budget WBS — i.e. the budget code
 * followed by a dot and a suffix:
 *
 *   budget WBS  PLN-0001-Bldg-1
 *   allowed WO  PLN-0001-Bldg-1.1   PLN-0001-Bldg-1.2   PLN-0001-Bldg-1.1.1
 *   NOT allowed PLN-0001-Bldg-2.1   XYZ-1               PLN-0001-Bldg-1
 *
 * If a project/tower has no budget WBS codes yet, validation is skipped
 * (nothing to match against).
 */
class WbsMatcher
{
    /** Normalise a WBS code for comparison: trim, uppercase, collapse spaces. */
    public static function norm(?string $wbs): string
    {
        return strtoupper(preg_replace('/\s+/', '', trim((string) $wbs)));
    }

    /**
     * @param  string[]  $budgetCodes  head-level budget WBS codes
     * @param  string[]  $woCodes      WBS codes used on the WO/PO
     * @return array{ok:bool, violations:array<int,array{row:int,wbs:string,allowed:bool}>}
     */
    public static function validate(array $woCodes, array $budgetCodes): array
    {
        $budget = array_values(array_unique(array_filter(array_map([self::class, 'norm'], $budgetCodes))));
        if (count($budget) === 0) {
            return ['ok' => true, 'violations' => []];
        }

        $violations = [];
        foreach (array_values($woCodes) as $i => $raw) {
            $wbs = self::norm($raw);
            if ($wbs === '') {
                continue; // optional WBS
            }
            if (! self::allowed($wbs, $budget)) {
                $violations[] = ['row' => $i + 1, 'wbs' => trim((string) $raw)];
            }
        }

        return ['ok' => count($violations) === 0, 'violations' => $violations];
    }

    /** Does $wbs equal a budget code + "." + suffix? */
    public static function allowed(string $wbs, array $budgetCodes): bool
    {
        foreach ($budgetCodes as $b) {
            if ($wbs !== $b && str_starts_with($wbs, $b.'.') && strlen($wbs) > strlen($b) + 1) {
                return true;
            }
        }
        return false;
    }

    /** Human readable error message for a validation failure. */
    public static function message(array $violations, array $budgetCodes): string
    {
        $bad = collect($violations)->take(8)->map(fn ($v) => "row {$v['row']}: {$v['wbs']}")->implode(', ');
        $sample = collect($budgetCodes)->map([self::class, 'norm'])->filter()->first();
        $hint = $sample ? " Expected format: {$sample}.1, {$sample}.2, {$sample}.1.1 …" : '';
        return "These WBS codes don't match any budget WBS (they must be a sub-code of a budget head, e.g. BUDGET-WBS.1): {$bad}.{$hint}";
    }
}
