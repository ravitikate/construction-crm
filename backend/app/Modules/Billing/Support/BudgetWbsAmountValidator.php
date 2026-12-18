<?php

namespace App\Modules\Billing\Support;

use App\Support\WbsMatcher;

class BudgetWbsAmountValidator
{
    public static function validate(array $budgetItems, array $committedItems, array $workOrderItems): array
    {
        $summary = self::summarize($budgetItems, $committedItems, $workOrderItems);
        $violations = array_values(array_filter($summary, fn ($row) => ! $row['within_budget']));

        return [
            'ok' => count($violations) === 0,
            'violations' => $violations,
            'summary' => $summary,
        ];
    }

    public static function summarize(array $budgetItems, array $committedItems, array $workOrderItems, bool $includeAllHeads = false): array
    {
        $budgetByHead = [];
        foreach ($budgetItems as $item) {
            $head = WbsMatcher::norm($item['wbs_code'] ?? null);
            if ($head === '') {
                continue;
            }
            $budgetByHead[$head] = ($budgetByHead[$head] ?? 0.0) + (float) ($item['amount'] ?? 0);
        }

        $committedByHead = [];
        foreach ($committedItems as $item) {
            $head = self::matchingHead($item['wbs_code'] ?? null, array_keys($budgetByHead));
            if ($head !== null) {
                $committedByHead[$head] = ($committedByHead[$head] ?? 0.0) + (float) ($item['amount'] ?? 0);
            }
        }

        $workOrderByHead = [];
        foreach ($workOrderItems as $item) {
            $head = self::matchingHead($item['wbs_code'] ?? null, array_keys($budgetByHead));
            if ($head !== null) {
                $workOrderByHead[$head] = ($workOrderByHead[$head] ?? 0.0) + (float) ($item['amount'] ?? 0);
            }
        }

        $summary = [];
        $summaryHeads = $includeAllHeads ? array_keys($budgetByHead) : array_keys($workOrderByHead);
        foreach ($summaryHeads as $head) {
            $workOrderAmount = $workOrderByHead[$head] ?? 0.0;
            $committedAmount = $committedByHead[$head] ?? 0.0;
            $totalAmount = $committedAmount + $workOrderAmount;
            $budgetAmount = $budgetByHead[$head];
            $summary[] = [
                'wbs_code' => $head,
                'budget_amount' => round($budgetAmount, 2),
                'committed_amount' => round($committedAmount, 2),
                'work_order_amount' => round($workOrderAmount, 2),
                'total_amount' => round($totalAmount, 2),
                'balance_amount' => round($budgetAmount - $totalAmount, 2),
                'within_budget' => $totalAmount <= $budgetAmount + 0.0001,
            ];
        }

        usort($summary, fn ($left, $right) => strcmp($left['wbs_code'], $right['wbs_code']));
        return $summary;
    }

    private static function matchingHead(?string $wbsCode, array $heads): ?string
    {
        $wbs = WbsMatcher::norm($wbsCode);
        if ($wbs === '') {
            return null;
        }

        $matches = array_filter($heads, fn ($head) => str_starts_with($wbs, $head.'.') && strlen($wbs) > strlen($head) + 1);
        usort($matches, fn ($left, $right) => strlen($right) <=> strlen($left));

        return $matches[0] ?? null;
    }
}
