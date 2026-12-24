<?php

namespace Tests\Unit;

use App\Modules\Billing\Support\BudgetWbsAmountValidator;
use PHPUnit\Framework\TestCase;

class BudgetWbsAmountValidatorTest extends TestCase
{
    public function test_work_order_amount_may_use_exact_remaining_wbs_budget(): void
    {
        $result = BudgetWbsAmountValidator::validate(
            [['wbs_code' => 'BLDG-1', 'amount' => 100]],
            [['wbs_code' => 'BLDG-1.1', 'amount' => 65]],
            [['wbs_code' => 'BLDG-1.2', 'amount' => 35]],
        );

        $this->assertTrue($result['ok']);
        $this->assertSame([], $result['violations']);
        $this->assertSame(0.0, $result['summary'][0]['balance_amount']);
        $this->assertTrue($result['summary'][0]['within_budget']);
    }

    public function test_work_order_is_rejected_when_existing_commitments_would_exceed_the_wbs_budget(): void
    {
        $result = BudgetWbsAmountValidator::validate(
            [['wbs_code' => 'BLDG-1', 'amount' => 100]],
            [
                ['wbs_code' => 'BLDG-1.1', 'amount' => 55],
                ['wbs_code' => 'BLDG-1.2', 'amount' => 30],
            ],
            [['wbs_code' => 'BLDG-1.3', 'amount' => 20]],
        );

        $this->assertFalse($result['ok']);
        $this->assertSame('BLDG-1', $result['violations'][0]['wbs_code']);
        $this->assertSame(105.0, $result['violations'][0]['total_amount']);
        $this->assertSame(-5.0, $result['summary'][0]['balance_amount']);
        $this->assertFalse($result['summary'][0]['within_budget']);
    }

    public function test_commitments_are_kept_separate_for_different_budget_heads(): void
    {
        $result = BudgetWbsAmountValidator::validate(
            [
                ['wbs_code' => 'BLDG-1', 'amount' => 50],
                ['wbs_code' => 'BLDG-2', 'amount' => 100],
            ],
            [['wbs_code' => 'BLDG-1.1', 'amount' => 45]],
            [['wbs_code' => 'BLDG-2.1', 'amount' => 80]],
        );

        $this->assertTrue($result['ok']);
        $this->assertSame([], $result['violations']);
    }

    public function test_preview_can_include_unassigned_budget_heads_and_existing_commitments(): void
    {
        $summary = BudgetWbsAmountValidator::summarize(
            [
                ['wbs_code' => 'BLDG-1', 'amount' => 100],
                ['wbs_code' => 'BLDG-2', 'amount' => 50],
            ],
            [['wbs_code' => 'BLDG-1.1', 'amount' => 40]],
            [],
            true,
        );

        $this->assertCount(2, $summary);
        $this->assertSame('BLDG-1', $summary[0]['wbs_code']);
        $this->assertSame(40.0, $summary[0]['committed_amount']);
        $this->assertSame(60.0, $summary[0]['balance_amount']);
        $this->assertSame(0.0, $summary[1]['work_order_amount']);
    }
}
