<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Permission;
use App\Modules\Billing\Models\AbstractApproval;
use App\Modules\Billing\Models\AbstractBill;
use App\Modules\Billing\Models\ApprovalFlow;
use App\Modules\Billing\Models\ApprovalLevel;
use App\Modules\Billing\Models\WorkOrder;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class AbstractBillEmergencyApprovalTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_higher_configured_authority_can_approve_abstract_and_records_level_one_as_skipped(): void
    {
        $workOrder = WorkOrder::query()->firstOrFail();
        $levelOneApprover = User::where('username', 'rahul')->firstOrFail();
        $higherApprover = User::where('username', 'priya')->firstOrFail();
        $flow = ApprovalFlow::updateOrCreate([
            'project_id' => $workOrder->project_id,
            'subproject_id' => $workOrder->subproject_id,
        ]);
        $flow->levels()->delete();
        ApprovalLevel::create([
            'approval_flow_id' => $flow->id,
            'level' => 1,
            'user_id' => $levelOneApprover->id,
            'time_limit' => 1,
            'time_unit' => 'days',
        ]);
        ApprovalLevel::create([
            'approval_flow_id' => $flow->id,
            'level' => 2,
            'user_id' => $higherApprover->id,
            'time_limit' => 1,
            'time_unit' => 'days',
        ]);

        $abstract = AbstractBill::create([
            'abstract_number' => 'TEST-ABSTRACT-OVERRIDE',
            'work_order_id' => $workOrder->id,
            'bill_date' => now()->toDateString(),
            'status' => 'in_approval',
            'current_level' => 1,
        ]);
        AbstractApproval::create([
            'abstract_bill_id' => $abstract->id,
            'level' => 1,
            'approver_id' => $levelOneApprover->id,
            'status' => 'pending',
        ]);

        $unassignedUser = User::where('username', 'neha')->firstOrFail();
        $this->actingAs($unassignedUser, 'sanctum')
            ->getJson("/api/bills/{$abstract->id}")
            ->assertOk()
            ->assertJsonPath('can.approve', false);
        $this->postJson("/api/bills/{$abstract->id}/act", ['decision' => 'approve'])
            ->assertForbidden();

        $this->actingAs($higherApprover, 'sanctum')
            ->getJson("/api/bills/{$abstract->id}")
            ->assertOk()
            ->assertJsonPath('can.approve', true);

        $this->postJson("/api/bills/{$abstract->id}/act", ['decision' => 'approve'])
            ->assertOk()
            ->assertJsonPath('status', 'abstract_approved')
            ->assertJsonPath('approval_chain.0.status', 'skipped')
            ->assertJsonPath('approval_chain.1.status', 'approved')
            ->assertJsonPath('approval_chain.1.approver', $higherApprover->name);
    }

    public function test_abstract_approve_and_reject_permissions_are_separate(): void
    {
        $workOrder = WorkOrder::query()->firstOrFail();
        $approver = User::where('username', 'rahul')->firstOrFail();
        $rejectPermission = Permission::where(['module' => 'bills', 'action' => 'reject_abstract'])->firstOrFail();
        $approver->role->permissions()->detach($rejectPermission->id);

        $abstract = AbstractBill::create([
            'abstract_number' => 'TEST-SEPARATE-ABSTRACT-PERMISSIONS',
            'work_order_id' => $workOrder->id,
            'bill_date' => now()->toDateString(),
            'status' => 'in_approval',
            'current_level' => 1,
        ]);
        AbstractApproval::create([
            'abstract_bill_id' => $abstract->id,
            'level' => 1,
            'approver_id' => $approver->id,
            'status' => 'pending',
        ]);

        $this->actingAs($approver, 'sanctum')
            ->getJson("/api/bills/{$abstract->id}")
            ->assertOk()
            ->assertJsonPath('can.approve', true)
            ->assertJsonPath('can.reject', false);
        $this->postJson("/api/bills/{$abstract->id}/act", ['decision' => 'reject', 'remarks' => 'Needs correction'])
            ->assertForbidden();
        $this->postJson("/api/bills/{$abstract->id}/act", ['decision' => 'approve'])
            ->assertOk()
            ->assertJsonPath('status', 'abstract_approved');
    }

    public function test_posting_observations_requires_bills_observe_permission(): void
    {
        $workOrder = WorkOrder::query()->firstOrFail();
        $viewer = User::where('username', 'neha')->firstOrFail();
        $observePermission = Permission::where(['module' => 'bills', 'action' => 'observe'])->firstOrFail();
        $viewer->role->permissions()->detach($observePermission->id);
        $abstract = AbstractBill::create([
            'abstract_number' => 'TEST-OBSERVATION-PERMISSION',
            'work_order_id' => $workOrder->id,
            'bill_date' => now()->toDateString(),
            'status' => 'draft',
        ]);

        $this->actingAs($viewer, 'sanctum')
            ->getJson("/api/bills/{$abstract->id}")
            ->assertOk()
            ->assertJsonPath('can.observe', false)
            ->assertJsonPath('messages', []);
        $this->postJson("/api/bills/{$abstract->id}/messages", ['body' => 'Please review', 'kind' => 'observation'])
            ->assertForbidden();
    }
}
