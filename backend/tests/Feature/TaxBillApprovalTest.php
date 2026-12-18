<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Billing\Models\AbstractBill;
use App\Modules\Billing\Models\TaxBill;
use App\Modules\Billing\Models\TaxBillApproval;
use App\Modules\Billing\Models\WorkOrder;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class TaxBillApprovalTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_tax_bill_moves_sequentially_through_approval_levels(): void
    {
        $workOrder = WorkOrder::query()->firstOrFail();
        $abstract = AbstractBill::create([
            'abstract_number' => 'TEST-SEQUENTIAL-ABSTRACT',
            'work_order_id' => $workOrder->id,
            'bill_date' => now()->toDateString(),
            'status' => 'bill_in_approval',
        ]);
        $taxBill = TaxBill::create([
            'abstract_bill_id' => $abstract->id,
            'bill_number' => 'TEST-SEQUENTIAL-BILL',
            'invoice_number' => 'TEST-SEQUENTIAL-INVOICE',
            'invoice_date' => now()->toDateString(),
            'taxable_amount' => 100,
            'gst_amount' => 18,
            'total_amount' => 118,
            'status' => 'in_approval',
            'current_level' => 1,
        ]);
        $levelOneApprover = User::where('username', 'rahul')->firstOrFail();
        $levelTwoApprover = User::where('username', 'priya')->firstOrFail();
        TaxBillApproval::create([
            'tax_bill_id' => $taxBill->id,
            'level' => 1,
            'approver_id' => $levelOneApprover->id,
            'status' => 'pending',
        ]);
        TaxBillApproval::create([
            'tax_bill_id' => $taxBill->id,
            'level' => 2,
            'approver_id' => $levelTwoApprover->id,
            'status' => 'pending',
        ]);

        $this->actingAs($levelTwoApprover, 'sanctum')
            ->getJson("/api/tax-bills/{$taxBill->id}")
            ->assertOk()
            ->assertJsonPath('can_act', false);
        $this->postJson("/api/tax-bills/{$taxBill->id}/act", ['decision' => 'approve'])
            ->assertForbidden();
        $this->assertDatabaseHas('tax_bill_approvals', [
            'tax_bill_id' => $taxBill->id,
            'level' => 2,
            'status' => 'pending',
        ]);

        $this->actingAs($levelOneApprover, 'sanctum')
            ->postJson("/api/tax-bills/{$taxBill->id}/act", ['decision' => 'approve'])
            ->assertOk()
            ->assertJsonPath('status', 'in_approval')
            ->assertJsonPath('current_level', 2)
            ->assertJsonPath('approvals.0.status', 'approved')
            ->assertJsonPath('approvals.1.status', 'pending');

        $this->actingAs($levelTwoApprover, 'sanctum')
            ->postJson("/api/tax-bills/{$taxBill->id}/act", ['decision' => 'approve'])
            ->assertOk()
            ->assertJsonPath('status', 'approved');

        $this->assertDatabaseHas('abstract_bills', [
            'id' => $abstract->id,
            'status' => 'approved',
        ]);
    }
}
