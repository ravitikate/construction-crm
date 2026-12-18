<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\Permission;
use App\Modules\Billing\Models\AbstractBillItem;
use App\Modules\Billing\Models\WorkOrder;
use App\Modules\Billing\Support\WorkOrderBudgetCommitments;
use App\Modules\Purchase\Models\PurchaseOrder;
use App\Modules\Purchase\Support\PurchaseOrderBudgetCommitments;
use Database\Seeders\DatabaseSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class OrderClosureTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DatabaseSeeder::class);
    }

    public function test_vendor_sees_only_own_approved_work_orders_and_cannot_open_drafts(): void
    {
        $vendor = User::where('username', 'vendor')->firstOrFail();
        $ownWorkOrder = WorkOrder::where('vendor_id', $vendor->vendor_id)->firstOrFail();
        $otherWorkOrder = WorkOrder::where('vendor_id', '!=', $vendor->vendor_id)->firstOrFail();
        $draft = WorkOrder::create([
            'order_number' => 'TEST-DRAFT-WO',
            'project_id' => $ownWorkOrder->project_id,
            'subproject_id' => $ownWorkOrder->subproject_id,
            'vendor_id' => $vendor->vendor_id,
            'order_date' => now()->toDateString(),
            'status' => 'draft',
            'total_amount' => 0,
        ]);

        $this->actingAs($vendor, 'sanctum')
            ->getJson('/api/work-orders')
            ->assertOk()
            ->assertJsonMissing(['order_number' => 'TEST-DRAFT-WO'])
            ->assertJsonMissing(['order_number' => $otherWorkOrder->order_number])
            ->assertJsonFragment(['order_number' => $ownWorkOrder->order_number]);

        $this->getJson("/api/work-orders/{$ownWorkOrder->id}")->assertOk();
        $this->getJson("/api/work-orders/{$draft->id}")->assertNotFound();
        $this->postJson("/api/work-orders/{$ownWorkOrder->id}/close")->assertForbidden();
        $this->getJson("/api/projects/{$ownWorkOrder->project_id}/details")->assertForbidden();
        $this->getJson("/api/subprojects/{$ownWorkOrder->subproject_id}/details")->assertForbidden();

        $ownPurchaseOrder = PurchaseOrder::where('vendor_id', $vendor->vendor_id)->where('status', 'validated')->firstOrFail();
        $this->getJson('/api/purchase-orders')
            ->assertOk()
            ->assertJsonFragment(['order_number' => $ownPurchaseOrder->order_number]);

        $draftPurchaseOrder = PurchaseOrder::where('status', 'draft')->firstOrFail();
        $draftPurchaseOrderVendor = User::where('user_type', 'vendor')
            ->where('vendor_id', $draftPurchaseOrder->vendor_id)
            ->firstOrFail();
        $this->actingAs($draftPurchaseOrderVendor, 'sanctum')
            ->getJson('/api/purchase-orders')
            ->assertOk()
            ->assertJsonMissing(['order_number' => $draftPurchaseOrder->order_number]);
        $this->getJson("/api/purchase-orders/{$draftPurchaseOrder->id}")->assertNotFound();
    }

    public function test_vendor_cannot_delete_work_orders_or_purchase_orders(): void
    {
        $vendor = User::where('username', 'vendor')->firstOrFail();
        $workOrder = WorkOrder::where('vendor_id', $vendor->vendor_id)->firstOrFail();
        $purchaseOrder = PurchaseOrder::where('vendor_id', $vendor->vendor_id)->firstOrFail();

        $this->actingAs($vendor, 'sanctum')
            ->deleteJson("/api/work-orders/{$workOrder->id}")
            ->assertForbidden();

        $this->deleteJson("/api/purchase-orders/{$purchaseOrder->id}")
            ->assertForbidden();
    }

    public function test_users_without_project_or_subproject_view_permission_cannot_open_details(): void
    {
        $accountsUser = User::where('username', 'neha')->firstOrFail();
        $projectId = \App\Models\Project::query()->value('id');
        $subprojectId = \App\Models\Subproject::query()->value('id');

        $this->actingAs($accountsUser, 'sanctum')
            ->getJson("/api/projects/{$projectId}/details")
            ->assertForbidden()
            ->assertJsonPath('message', "You don't have permission to view project details.");

        $this->getJson("/api/subprojects/{$subprojectId}/details")
            ->assertForbidden()
            ->assertJsonPath('message', "You don't have permission to view tower details.");
    }

    public function test_validated_orders_cannot_be_downgraded_instead_of_closed(): void
    {
        $workOrder = WorkOrder::where('status', 'validated')->firstOrFail();
        $purchaseOrder = PurchaseOrder::where('status', 'validated')->firstOrFail();
        $admin = User::where('username', 'admin')->firstOrFail();

        $this->actingAs($admin, 'sanctum')
            ->patchJson("/api/work-orders/{$workOrder->id}/status", ['status' => 'draft'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);

        $this->patchJson("/api/purchase-orders/{$purchaseOrder->id}/status", ['status' => 'cancelled'])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['status']);
    }

    public function test_work_order_close_waits_for_final_abstract_approval_and_releases_only_unused_amount(): void
    {
        $workOrder = WorkOrder::where('order_number', 'PL1412/WO/WRKC/26-27/Tower-1/M/1')->firstOrFail();
        $admin = User::where('username', 'admin')->firstOrFail();

        $this->actingAs($admin, 'sanctum')
            ->deleteJson("/api/work-orders/{$workOrder->id}")
            ->assertUnprocessable()
            ->assertJsonPath('message', 'This work order has an abstract or bill and cannot be deleted.');

        $this->actingAs($admin, 'sanctum')
            ->postJson("/api/work-orders/{$workOrder->id}/close")
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['abstracts']);

        $workOrder->abstracts()->update(['status' => 'approved']);
        $approvedAmount = (float) AbstractBillItem::query()
            ->whereHas('abstract', fn ($query) => $query->where('work_order_id', $workOrder->id)->where('status', 'approved'))
            ->sum('amount');
        $totalAmount = (float) $workOrder->items()->sum('amount');

        $response = $this->postJson("/api/work-orders/{$workOrder->id}/close")
            ->assertOk()
            ->assertJsonPath('work_order.status', 'closed');

        $this->assertEquals(round($approvedAmount, 2), $response->json('used_amount'));
        $this->assertEquals(round($totalAmount - $approvedAmount, 2), $response->json('released_amount'));
        $this->assertEquals(
            round($approvedAmount, 2),
            round(array_sum(array_column(WorkOrderBudgetCommitments::forScope($workOrder->project_id, $workOrder->subproject_id), 'amount')), 2)
        );

        $vendor = User::where('username', 'vendor')->firstOrFail();
        $this->actingAs($vendor, 'sanctum')
            ->postJson('/api/bills', [
                'work_order_id' => $workOrder->id,
                'items' => [['work_order_item_id' => $workOrder->items()->value('id'), 'qty' => 0.1]],
            ])
            ->assertUnprocessable()
            ->assertJsonValidationErrors(['work_order']);
    }

    public function test_work_order_close_saves_amended_executed_quantities_and_releases_the_rest(): void
    {
        $workOrder = WorkOrder::where('order_number', 'PL1412/WO/WRKC/26-27/Tower-1/M/1')->firstOrFail();
        $workOrder->abstracts()->update(['status' => 'approved']);
        $items = $workOrder->items()->get();
        $finalQuantities = $items->mapWithKeys(function ($item) {
            $approvedQty = $item->approvedQty();
            return [$item->id => min((float) $item->quantity, $approvedQty + 0.125)];
        });
        $usedAmount = $items->sum(fn ($item) => round($finalQuantities[$item->id] * (float) $item->rate, 2));
        $totalAmount = (float) $items->sum('amount');
        $payload = ['items' => $items->map(fn ($item) => [
            'work_order_item_id' => $item->id,
            'executed_quantity' => $finalQuantities[$item->id],
        ])->all()];

        $this->actingAs(User::where('username', 'admin')->firstOrFail(), 'sanctum')
            ->postJson("/api/work-orders/{$workOrder->id}/close", $payload)
            ->assertOk()
            ->assertJsonPath('used_amount', round($usedAmount, 2))
            ->assertJsonPath('released_amount', round($totalAmount - $usedAmount, 2));

        foreach ($finalQuantities as $itemId => $quantity) {
            $this->assertDatabaseHas('work_order_items', [
                'id' => $itemId,
                'executed_qty' => $quantity,
            ]);
        }

        $this->assertEquals(
            round($usedAmount, 2),
            round(array_sum(array_column(WorkOrderBudgetCommitments::forScope($workOrder->project_id, $workOrder->subproject_id), 'amount')), 2)
        );
    }

    public function test_purchase_order_close_records_used_quantities_and_releases_remaining_wbs_amount(): void
    {
        $purchaseOrder = PurchaseOrder::where('status', 'validated')->firstOrFail();
        $vendor = User::where('user_type', 'vendor')->where('vendor_id', $purchaseOrder->vendor_id)->firstOrFail();
        $closer = User::where('username', 'priya')->firstOrFail();
        $items = $purchaseOrder->items()->get();
        $usedQuantities = [];
        $usedAmount = 0.0;
        $releasedAmount = 0.0;

        foreach ($items as $item) {
            $usedQuantity = round((float) $item->quantity / 2, 3);
            $usedQuantities[$item->id] = $usedQuantity;
            $usedLineAmount = round($usedQuantity * (float) $item->rate, 2);
            $usedAmount += $usedLineAmount;
            $releasedAmount += (float) $item->amount - $usedLineAmount;
        }

        $payload = [
            'items' => $items->map(fn ($item) => [
                'purchase_order_item_id' => $item->id,
                'used_quantity' => $usedQuantities[$item->id],
            ])->all(),
        ];

        $this->actingAs($vendor, 'sanctum')
            ->postJson("/api/purchase-orders/{$purchaseOrder->id}/close", $payload)
            ->assertForbidden();

        $closePermission = Permission::where('module', 'purchase_orders')->where('action', 'close')->firstOrFail();
        $closer->role->permissions()->syncWithoutDetaching([$closePermission->id]);
        $response = $this->actingAs($closer, 'sanctum')
            ->postJson("/api/purchase-orders/{$purchaseOrder->id}/close", $payload)
            ->assertOk()
            ->assertJsonPath('purchase_order.status', 'closed');

        $this->assertEquals(round($usedAmount, 2), $response->json('used_amount'));
        $this->assertEquals(round($releasedAmount, 2), $response->json('released_amount'));

        $rows = PurchaseOrderBudgetCommitments::forScope($purchaseOrder->project_id, $purchaseOrder->subproject_id);
        $this->assertEquals(round($usedAmount, 2), round(array_sum(array_column($rows, 'amount')), 2));
    }
}
