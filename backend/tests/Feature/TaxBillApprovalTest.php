<?php

namespace Tests\Feature;

use App\Models\User;
use App\Modules\Billing\Models\AbstractBill;
use App\Modules\Billing\Models\AbstractBillItem;
use App\Modules\Billing\Models\TaxBill;
use App\Modules\Billing\Models\TaxBillApproval;
use App\Modules\Billing\Models\WorkOrder;
use App\Modules\Billing\Models\WorkOrderItem;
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

    public function test_tax_bill_detail_includes_all_abstract_items(): void
    {
        $workOrder = WorkOrder::query()->firstOrFail();
        $abstract = AbstractBill::create([
            'abstract_number' => 'TEST-ITEMS-ABSTRACT',
            'work_order_id' => $workOrder->id,
            'bill_date' => now()->toDateString(),
            'status' => 'approved',
        ]);
        $workOrderItem = WorkOrderItem::create([
            'work_order_id' => $workOrder->id,
            'sr_no' => 1,
            'wbs_code' => '01.01',
            'description' => 'Concrete work',
            'unit' => 'm3',
            'quantity' => 10,
        ]);
        AbstractBillItem::create([
            'abstract_bill_id' => $abstract->id,
            'work_order_item_id' => $workOrderItem->id,
            'prev_qty' => 2,
            'qty' => 3,
            'rate' => 100,
            'amount' => 300,
            'gst_percent' => 18,
            'gst_amount' => 54,
            'retention_percent' => 5,
            'retention_amount' => 15,
            'total' => 339,
        ]);
        $taxBill = TaxBill::create([
            'abstract_bill_id' => $abstract->id,
            'bill_number' => 'TEST-ITEMS-BILL',
            'invoice_number' => 'TEST-ITEMS-INVOICE',
            'invoice_date' => now()->toDateString(),
            'taxable_amount' => 300,
            'gst_amount' => 54,
            'total_amount' => 339,
            'status' => 'approved',
        ]);

        $this->actingAs(User::where('username', 'admin')->firstOrFail(), 'sanctum')
            ->getJson("/api/tax-bills/{$taxBill->id}")
            ->assertOk()
            ->assertJsonCount(1, 'items')
            ->assertJsonPath('items.0.description', 'Concrete work')
            ->assertJsonPath('items.0.qty', 3)
            ->assertJsonPath('items.0.total', 339);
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
        $unassignedUser = User::where('username', 'neha')->firstOrFail();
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

        $this->actingAs($unassignedUser, 'sanctum')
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

    public function test_assigned_tax_bill_approver_also_needs_tax_bill_permission(): void
    {
        $workOrder = WorkOrder::query()->firstOrFail();
        $abstract = AbstractBill::create([
            'abstract_number' => 'TEST-TAX-BILL-PERMISSION',
            'work_order_id' => $workOrder->id,
            'bill_date' => now()->toDateString(),
            'status' => 'bill_in_approval',
        ]);
        $taxBill = TaxBill::create([
            'abstract_bill_id' => $abstract->id,
            'bill_number' => 'TEST-TAX-BILL-PERMISSION-BILL',
            'invoice_number' => 'TEST-TAX-BILL-PERMISSION-INVOICE',
            'invoice_date' => now()->toDateString(),
            'taxable_amount' => 100,
            'gst_amount' => 18,
            'total_amount' => 118,
            'status' => 'in_approval',
            'current_level' => 1,
        ]);
        $approverWithoutBillPermission = User::where('username', 'neha')->firstOrFail();
        TaxBillApproval::create([
            'tax_bill_id' => $taxBill->id,
            'level' => 1,
            'approver_id' => $approverWithoutBillPermission->id,
            'status' => 'pending',
        ]);

        $this->actingAs($approverWithoutBillPermission, 'sanctum')
            ->getJson("/api/tax-bills/{$taxBill->id}")
            ->assertOk()
            ->assertJsonPath('can_act', false)
            ->assertJsonPath('can_approve', false)
            ->assertJsonPath('can_reject', false);
        $this->postJson("/api/tax-bills/{$taxBill->id}/act", ['decision' => 'approve'])
            ->assertForbidden();
    }

    public function test_higher_tax_bill_approver_can_override_and_skip_lower_level(): void
    {
        $workOrder = WorkOrder::query()->firstOrFail();
        $abstract = AbstractBill::create([
            'abstract_number' => 'TEST-OVERRIDE-ABSTRACT',
            'work_order_id' => $workOrder->id,
            'bill_date' => now()->toDateString(),
            'status' => 'bill_in_approval',
        ]);
        $taxBill = TaxBill::create([
            'abstract_bill_id' => $abstract->id,
            'bill_number' => 'TEST-OVERRIDE-BILL',
            'invoice_number' => 'TEST-OVERRIDE-INVOICE',
            'invoice_date' => now()->toDateString(),
            'taxable_amount' => 100,
            'gst_amount' => 18,
            'total_amount' => 118,
            'status' => 'in_approval',
            'current_level' => 1,
        ]);
        $levelOneApprover = User::where('username', 'rahul')->firstOrFail();
        $levelTwoApprover = User::where('username', 'priya')->firstOrFail();
        $levelThreeApprover = User::where('username', 'admin')->firstOrFail();

        foreach ([
            [1, $levelOneApprover],
            [2, $levelTwoApprover],
            [3, $levelThreeApprover],
        ] as [$level, $approver]) {
            TaxBillApproval::create([
                'tax_bill_id' => $taxBill->id,
                'level' => $level,
                'approver_id' => $approver->id,
                'status' => 'pending',
            ]);
        }

        $this->actingAs($levelTwoApprover, 'sanctum')
            ->getJson("/api/tax-bills/{$taxBill->id}")
            ->assertOk()
            ->assertJsonPath('can_act', true)
            ->assertJsonPath('action_level', 2);

        $this->postJson("/api/tax-bills/{$taxBill->id}/act", ['decision' => 'approve'])
            ->assertOk()
            ->assertJsonPath('status', 'in_approval')
            ->assertJsonPath('current_level', 3)
            ->assertJsonPath('approvals.0.status', 'skipped')
            ->assertJsonPath('approvals.1.status', 'approved')
            ->assertJsonPath('approvals.2.status', 'pending');

        $this->actingAs($levelThreeApprover, 'sanctum')
            ->postJson("/api/tax-bills/{$taxBill->id}/act", ['decision' => 'approve'])
            ->assertOk()
            ->assertJsonPath('status', 'approved');
    }

    public function test_level_two_rejection_returns_tax_bill_to_level_one(): void
    {
        $workOrder = WorkOrder::query()->firstOrFail();
        $abstract = AbstractBill::create([
            'abstract_number' => 'TEST-RETURN-LEVEL-ONE',
            'work_order_id' => $workOrder->id,
            'bill_date' => now()->toDateString(),
            'status' => 'bill_in_approval',
        ]);
        $taxBill = TaxBill::create([
            'abstract_bill_id' => $abstract->id,
            'bill_number' => 'TEST-RETURN-LEVEL-ONE-BILL',
            'invoice_number' => 'TEST-RETURN-LEVEL-ONE-INVOICE',
            'invoice_date' => now()->toDateString(),
            'taxable_amount' => 100,
            'gst_amount' => 18,
            'total_amount' => 118,
            'status' => 'in_approval',
            'current_level' => 2,
        ]);
        $levelOneApprover = User::where('username', 'rahul')->firstOrFail();
        $levelTwoApprover = User::where('username', 'priya')->firstOrFail();
        $levelThreeApprover = User::where('username', 'admin')->firstOrFail();
        foreach ([
            [1, $levelOneApprover],
            [2, $levelTwoApprover],
            [3, $levelThreeApprover],
        ] as [$level, $approver]) {
            TaxBillApproval::create([
                'tax_bill_id' => $taxBill->id,
                'level' => $level,
                'approver_id' => $approver->id,
                'status' => $level === 1 ? 'approved' : 'pending',
            ]);
        }

        $this->actingAs($levelTwoApprover, 'sanctum')
            ->postJson("/api/tax-bills/{$taxBill->id}/act", ['decision' => 'reject', 'remarks' => 'Please recheck quantities'])
            ->assertOk()
            ->assertJsonPath('status', 'in_approval')
            ->assertJsonPath('current_level', 1)
            ->assertJsonPath('approvals.0.status', 'pending')
            ->assertJsonPath('approvals.1.status', 'pending')
            ->assertJsonPath('approvals.2.status', 'pending');

        $this->assertDatabaseHas('abstract_bills', ['id' => $abstract->id, 'status' => 'bill_in_approval']);
    }

    public function test_level_one_rejection_returns_invoice_to_vendor_for_resubmission(): void
    {
        $vendor = User::where('username', 'vendor')->firstOrFail();
        $workOrder = WorkOrder::where('vendor_id', $vendor->vendor_id)->firstOrFail();
        $abstract = AbstractBill::create([
            'abstract_number' => 'TEST-VENDOR-RESUBMIT',
            'work_order_id' => $workOrder->id,
            'bill_date' => now()->toDateString(),
            'status' => 'bill_in_approval',
        ]);
        $taxBill = TaxBill::create([
            'abstract_bill_id' => $abstract->id,
            'bill_number' => 'TEST-VENDOR-RESUBMIT-BILL',
            'invoice_number' => 'TEST-ORIGINAL-INVOICE',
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

        $this->actingAs($levelOneApprover, 'sanctum')
            ->postJson("/api/tax-bills/{$taxBill->id}/act", ['decision' => 'reject', 'remarks' => 'Correct invoice total'])
            ->assertOk()
            ->assertJsonPath('status', 'returned_to_vendor');
        $this->assertDatabaseHas('abstract_bills', ['id' => $abstract->id, 'status' => 'abstract_approved']);

        $this->actingAs($vendor, 'sanctum')
            ->postJson("/api/bills/{$abstract->id}/invoice", [
                'invoice_number' => 'TEST-CORRECTED-INVOICE',
                'invoice_date' => now()->toDateString(),
            ])
            ->assertCreated();

        $taxBill->refresh();
        $this->assertSame('in_approval', $taxBill->status);
        $this->assertSame('TEST-CORRECTED-INVOICE', $taxBill->invoice_number);
        $this->assertSame(1, (int) $taxBill->current_level);
        $this->assertSame(
            $taxBill->approvals()->count(),
            $taxBill->approvals()->where('status', 'pending')->count()
        );
        $this->assertDatabaseHas('abstract_bills', ['id' => $abstract->id, 'status' => 'bill_in_approval']);
    }
}
