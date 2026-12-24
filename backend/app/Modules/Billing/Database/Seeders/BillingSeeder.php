<?php

namespace App\Modules\Billing\Database\Seeders;

use App\Models\BillingCompany;
use App\Models\Project;
use App\Models\Subproject;
use App\Models\User;
use App\Models\Vendor;
use App\Modules\Billing\Models\AbstractApproval;
use App\Modules\Billing\Models\AbstractBill;
use App\Modules\Billing\Models\AbstractBillItem;
use App\Modules\Billing\Models\ApprovalFlow;
use App\Modules\Billing\Models\ApprovalLevel;
use App\Modules\Billing\Models\BillEvent;
use App\Modules\Billing\Models\Budget;
use App\Modules\Billing\Models\BudgetItem;
use App\Modules\Billing\Models\WorkOrder;
use App\Modules\Billing\Models\WorkOrderItem;
use App\Modules\Purchase\Models\PurchaseOrder;
use App\Modules\Purchase\Models\PurchaseOrderItem;
use Illuminate\Database\Seeder;

/**
 * Billing module seed: approval flows, budgets, work orders (BOQ) and demo
 * abstract bills in each state. Called by DatabaseSeeder only when billing
 * is enabled — looks core entities up by their seeded keys, so it does not
 * depend on the core seeder's local variables.
 */
class BillingSeeder extends Seeder
{
    public function run(): void
    {
        $project = Project::where('short_code', 'PL1412')->firstOrFail();
        $tower1 = Subproject::where('project_id', $project->id)->where('name', 'Tower 1')->firstOrFail();
        $tower4 = Subproject::where('project_id', $project->id)->where('name', 'Tower 4')->firstOrFail();
        $admin = User::where('username', 'admin')->firstOrFail();
        $priya = User::where('username', 'priya')->firstOrFail();
        $rahul = User::where('username', 'rahul')->firstOrFail();
        $neha = User::where('username', 'neha')->firstOrFail();
        $company = BillingCompany::where('name', 'Planedge Consultants Pvt. Ltd.')->firstOrFail();
        $vendor = Vendor::where('name', 'Siddhi Group')->firstOrFail();
        $vendor2 = Vendor::where('name', 'Sai Fabrication')->firstOrFail();
        $vendorUser = User::where('username', 'vendor')->firstOrFail();

        // ---------- Approval flows: project-level default + subproject-specific ----------
        $flow = ApprovalFlow::create(['project_id' => $project->id, 'subproject_id' => null]);
        ApprovalLevel::create(['approval_flow_id' => $flow->id, 'level' => 1, 'user_id' => $rahul->id, 'designation' => 'Project Engineer', 'time_limit' => 24, 'time_unit' => 'hours']);
        ApprovalLevel::create(['approval_flow_id' => $flow->id, 'level' => 2, 'user_id' => $admin->id, 'designation' => 'Director', 'time_limit' => 2, 'time_unit' => 'days']);

        // Tower 4 gets its own 2-level sequence with an extra accounts level
        $flowT4 = ApprovalFlow::create(['project_id' => $project->id, 'subproject_id' => $tower4->id]);
        ApprovalLevel::create(['approval_flow_id' => $flowT4->id, 'level' => 1, 'user_id' => $rahul->id, 'designation' => 'Project Engineer', 'time_limit' => 24, 'time_unit' => 'hours']);
        ApprovalLevel::create(['approval_flow_id' => $flowT4->id, 'level' => 2, 'user_id' => $priya->id, 'designation' => 'Project Manager', 'time_limit' => 1, 'time_unit' => 'days']);
        ApprovalLevel::create(['approval_flow_id' => $flowT4->id, 'level' => 3, 'user_id' => $neha->id, 'designation' => 'Accounts Head', 'time_limit' => 1, 'time_unit' => 'days']);

        // ---------- Budget (reference image: budget heads with amounts) ----------
        $budgetHeads = [
            [1, 'Earth Work', 'PL1378-Bldg-1', 2808329.00, 'Building'],
            [2, 'RCC & Steel Structure Work', 'PL1378-Bldg-2', 83701767.00, 'Building'],
            [3, 'Masonry, Plaster Work', 'PL1378-Bldg-3', 8969395.00, 'Building'],
            [4, 'Waterproofing Work', 'PL1378-Bldg-4', 1907426.00, 'Building'],
            [5, 'Doors & Wooden Work', 'PL1378-Bldg-5', 1634343.00, 'Building'],
            [6, 'Windows & Sliding Doors', 'PL1378-Bldg-6', 639414.00, 'Building'],
            [7, 'Flooring and Tiling Work', 'PL1378-Bldg-7', 6997455.00, 'Building'],
            [8, 'MS & SS Works- Grills & Railings', 'PL1378-Bldg-8', 1341176.73, 'Building'],
            [9, 'Painting & Polishing Work', 'PL1378-Bldg-9', 3565764.81, 'Building'],
            [10, 'Plumbing, Drainage Work', 'PL1378-Bldg-10', 2980422.69, 'Building'],
            [11, 'Electrical Work', 'PL1378-Bldg-11', 59060683.26, 'Building'],
            [12, 'Lift Work', 'PL1378-Bldg-12', 8247691.71, 'Building'],
            [13, 'Buildings Fire Fighting Work', 'PL1378-Bldg-13', 47361790.03, 'Building'],
            [14, 'Elevation, Glazing, Facade Work', 'PL1378-Bldg-14', 20245360.03, 'Building'],
            [15, 'Bldg Amenities-HVAC System, ID Lobby', 'PL1378-Bldg-15', 7662439.60, 'Building'],
            [16, 'Misc, Dep. Labour, Cleaning', 'PL1378-Bldg-16', 8149989.87, 'Building'],
            [17, 'Civil Infrastructure', 'PL1378-Bldg-17', 4736179.03, 'Building'],
            [18, 'Services Civil Infrastructure', 'PL1378-Bldg-18', 2024530.03, 'Development'],
            [19, 'Plumbing Services', 'PL1378-Bldg-19', 62439.60, 'Development'],
            [20, 'Electrical Services', 'PL1378-Bldg-20', 84989.87, 'Development'],
            [21, 'Project Amenities', 'PL1378-Bldg-21', 46179.03, 'Development'],
            [22, 'Technical Consultants', 'PL1378-Bldg-22', 2245360.03, 'Technical'],
            [23, 'Site overhead Expenses', 'PL1378-Bldg-23', 62439.60, 'Technical'],
        ];
        $budget = Budget::create([
            'project_id' => $project->id, 'subproject_id' => $tower4->id,
            'title' => 'Tower 4 — Revised Budget FY 26-27', 'status' => 'validated',
            'created_by' => $priya->id,
        ]);
        $total = 0.0;
        foreach ($budgetHeads as [$sr, $head, $wbs, $amount, $type]) {
            $total += $amount;
            BudgetItem::create([
                'budget_id' => $budget->id, 'sr_no' => $sr, 'budget_head' => $head, 'wbs_code' => $wbs,
                'description' => $head, 'unit' => null, 'quantity' => 1, 'rate' => $amount, 'amount' => $amount, 'type' => $type,
            ]);
        }
        $budget->update(['total_amount' => round($total, 2)]);

        // Second budget: Tower 1 head-level budget (PL0001-Bldg-1 … 5).
        // Budget WBS codes are HEAD level; WO/PO lines use sub-codes (PL0001-Bldg-1.1, …-1.2, …-1.1.1).
        $boq = $this->boqRows();
        $headTotals = [];
        foreach ($boq as $row) {
            $head = preg_replace('/\.[0-9]+$/', '', $row['wbs_code']); // strip trailing .N → head code
            $amount = round($row['quantity'] * $row['rate'], 2);
            $headTotals[$head] = ($headTotals[$head] ?? 0) + $amount;
        }
        $budget2 = Budget::create([
            'project_id' => $project->id, 'subproject_id' => $tower1->id,
            'title' => 'Tower 1 — Civil BOQ Budget', 'status' => 'validated', 'created_by' => $priya->id,
        ]);
        $total2 = 0.0; $i = 0;
        $headNames = ['1' => 'Earth Work', '2' => 'RCC & Steel Structure Work', '3' => 'Reinforcement Steel', '4' => 'Masonry Work', '5' => 'Plaster Work'];
        foreach ($headTotals as $head => $amount) {
            $i++; $total2 += $amount;
            $n = substr(strrchr($head, '-'), 1);
            BudgetItem::create([
                'budget_id' => $budget2->id, 'sr_no' => $i, 'budget_head' => $headNames[$n] ?? $head, 'wbs_code' => $head,
                'description' => $headNames[$n] ?? $head, 'unit' => null, 'quantity' => 1, 'rate' => $amount,
                'amount' => $amount, 'type' => 'Building',
            ]);
        }
        $budget2->update(['total_amount' => round($total2, 2)]);

        // ---------- Work Order with the EXACT BOQ from the Excel screenshot ----------
        $wo = WorkOrder::create([
            'order_number' => 'PL1412/WO/WRKC/26-27/Tower-1/M/1',
            'project_id' => $project->id, 'subproject_id' => $tower1->id,
            'billing_company_id' => $company->id, 'vendor_id' => $vendor->id,
            'category' => 'contractor', 'category_type' => 'material_labour',
            'reference_number' => 'REF-CIVIL-001', 'order_date' => '2026-12-01', 'expected_date' => '2027-06-30',
            'min_billing_limit' => 100000, 'billing_cycle' => 'Monthly', 'payment_duration' => '45 days',
            'retention_percent' => 5, 'total_amount' => 0, 'status' => 'validated', 'created_by' => $admin->id,
        ]);
        $woTotal = 0.0;
        foreach ($boq as $i => $row) {
            $amount = round($row['quantity'] * $row['rate'], 2);
            $woTotal += $amount;
            WorkOrderItem::create([
                'work_order_id' => $wo->id, 'sr_no' => $i + 1,
                'wbs_code' => $row['wbs_code'], 'description' => $row['description'], 'unit' => $row['unit'],
                'quantity' => $row['quantity'], 'rate' => $row['rate'], 'amount' => $amount,
                'retention_percent' => $row['retention'], 'gst_percent' => $row['gst'],
            ]);
        }
        $wo->update(['total_amount' => round($woTotal, 2)]);

        // A second validated WO on Tower 4 (Sai Fabrication) so the vendor has 2 orders
        $wo2 = WorkOrder::create([
            'order_number' => 'PL1412/WO/WRKC/26-27/Tower-4/M/209',
            'project_id' => $project->id, 'subproject_id' => $tower4->id,
            'billing_company_id' => $company->id, 'vendor_id' => $vendor2->id,
            'category' => 'contractor', 'category_type' => 'labour',
            'reference_number' => 'REF-FAB-209', 'order_date' => '2026-11-21', 'expected_date' => '2027-03-31',
            'min_billing_limit' => 50000, 'billing_cycle' => 'Monthly', 'payment_duration' => '30 days',
            'retention_percent' => 0, 'total_amount' => 0, 'status' => 'validated', 'created_by' => $admin->id,
        ]);
        $wo2Total = 0.0;
        foreach ([
            ['PL1378-Bldg-8.1', 'Fabrication of MS Grills and Railings', 'MT', 12.0, 14500, 5, 18],
            ['PL1378-Bldg-8.2', 'SS Handrail — 304 grade, mirror finish', 'RM', 240.0, 2400, 5, 18],
            ['PL1378-Bldg-8.3', 'Erection and Fixing at site', 'MT', 12.0, 3200, 0, 18],
        ] as $i => [$wbs, $desc, $unit, $qty, $rate, $ret, $gst]) {
            $amount = round($qty * $rate, 2);
            $wo2Total += $amount;
            WorkOrderItem::create([
                'work_order_id' => $wo2->id, 'sr_no' => $i + 1, 'wbs_code' => $wbs, 'description' => $desc, 'unit' => $unit,
                'quantity' => $qty, 'rate' => $rate, 'amount' => $amount, 'retention_percent' => $ret, 'gst_percent' => $gst,
            ]);
        }
        $wo2->update(['total_amount' => round($wo2Total, 2)]);

        // ---------- Demo bills in every state ----------
        $this->seedDemoBills($wo, $vendorUser, $rahul);

        // ---------- Purchase orders (module: purchase — only when enabled) ----------
        if (\App\Support\ModuleRegistry::enabled('purchase') && class_exists(PurchaseOrder::class)) {
            $this->seedPurchaseOrders($project, $tower1, $tower4, $company, $vendor, $vendor2, $admin);
        }
    }

    /** Seed a validated PO + a draft PO on Tower 4 / Tower 1 with WBS under budget heads. */
    private function seedPurchaseOrders($project, $tower1, $tower4, $company, $vendor, $vendor2, $admin): void
    {
        $po = PurchaseOrder::create([
            'order_number' => 'PL1412/PO/26-27/Tower-4/1',
            'project_id' => $project->id, 'subproject_id' => $tower4->id,
            'billing_company_id' => $company->id, 'vendor_id' => $vendor->id,
            'category' => 'material', 'category_type' => 'material',
            'reference_number' => 'REF-PO-001', 'order_date' => '2026-12-05', 'expected_date' => '2027-01-31',
            'min_billing_limit' => 0, 'billing_cycle' => 'Monthly', 'payment_duration' => '30 days',
            'retention_percent' => 0, 'total_amount' => 0, 'status' => 'validated', 'created_by' => $admin->id,
            'notes' => 'Steel & cement procurement for Tower 4 slab works',
        ]);
        $total = 0.0;
        foreach ([
            ['PL1378-Bldg-2.1', 'TMT Steel Fe-500D bars', 'MT', 20.0, 58000, 0, 18],
            ['PL1378-Bldg-2.2', 'OPC-53 Grade Cement (bags)', 'Nos', 1000.0, 410, 0, 28],
        ] as $i => [$wbs, $desc, $unit, $qty, $rate, $ret, $gst]) {
            $amount = round($qty * $rate, 2);
            $total += $amount;
            PurchaseOrderItem::create([
                'purchase_order_id' => $po->id, 'sr_no' => $i + 1, 'wbs_code' => $wbs, 'description' => $desc,
                'unit' => $unit, 'quantity' => $qty, 'rate' => $rate, 'amount' => $amount,
                'retention_percent' => $ret, 'gst_percent' => $gst,
            ]);
        }
        $po->update(['total_amount' => round($total, 2)]);

        $po2 = PurchaseOrder::create([
            'order_number' => 'PL1412/PO/26-27/Tower-1/2',
            'project_id' => $project->id, 'subproject_id' => $tower1->id,
            'billing_company_id' => $company->id, 'vendor_id' => $vendor2->id,
            'category' => 'service', 'category_type' => 'service',
            'reference_number' => 'REF-PO-002', 'order_date' => '2026-12-10', 'expected_date' => '2026-12-31',
            'min_billing_limit' => 0, 'billing_cycle' => 'Monthly', 'payment_duration' => '15 days',
            'retention_percent' => 0, 'total_amount' => 0, 'status' => 'draft', 'created_by' => $admin->id,
            'notes' => 'Excavation machinery hire',
        ]);
        $total2 = 0.0;
        foreach ([
            ['PL0001-Bldg-1.1', 'Excavator hire with operator (JCB)', 'Month', 1.0, 185000, 0, 18],
        ] as $i => [$wbs, $desc, $unit, $qty, $rate, $ret, $gst]) {
            $amount = round($qty * $rate, 2);
            $total2 += $amount;
            PurchaseOrderItem::create([
                'purchase_order_id' => $po2->id, 'sr_no' => $i + 1, 'wbs_code' => $wbs, 'description' => $desc,
                'unit' => $unit, 'quantity' => $qty, 'rate' => $rate, 'amount' => $amount,
                'retention_percent' => $ret, 'gst_percent' => $gst,
            ]);
        }
        $po2->update(['total_amount' => round($total2, 2)]);
    }

    private function seedDemoBills(WorkOrder $wo, User $vendorUser, User $approver): void
    {
        $items = $wo->items()->orderBy('sr_no')->get();

        // RA-1: approved history (first 2 items partly executed)
        $bill1 = AbstractBill::create([
            'abstract_number' => $wo->order_number.'/ABS/01', 'work_order_id' => $wo->id, 'ra_no' => 1,
            'bill_date' => now()->subDays(20)->toDateString(), 'status' => 'approved', 'current_level' => 1,
            'submitted_by' => $vendorUser->id, 'submitted_at' => now()->subDays(20), 'remarks' => 'First running bill',
        ]);
        $this->fillBill($bill1, $items, [0 => 0.6, 1 => 0.5, 3 => 0.4]);

        // RA-2: approved (item 2 partial)
        $bill2 = AbstractBill::create([
            'abstract_number' => $wo->order_number.'/ABS/02', 'work_order_id' => $wo->id, 'ra_no' => 2,
            'bill_date' => now()->subDays(9)->toDateString(), 'status' => 'approved', 'current_level' => 1,
            'submitted_by' => $vendorUser->id, 'submitted_at' => now()->subDays(9), 'remarks' => 'Second running bill',
        ]);
        $this->fillBill($bill2, $items, [0 => 0.4, 2 => 0.3, 4 => 0.25]);

        // RA-3: in approval (pending at level 1 for the approver)
        $bill3 = AbstractBill::create([
            'abstract_number' => $wo->order_number.'/ABS/03', 'work_order_id' => $wo->id, 'ra_no' => 3,
            'bill_date' => now()->toDateString(), 'status' => 'in_approval', 'current_level' => 1,
            'submitted_by' => $vendorUser->id, 'submitted_at' => now(), 'remarks' => 'Third running bill — pending your approval',
        ]);
        $this->fillBill($bill3, $items, [3 => 0.5, 5 => 0.35, 8 => 0.2]);
        $flow = ApprovalFlow::with('levels')->where('project_id', $wo->project_id)->whereNull('subproject_id')->first();
        foreach ($flow->levels as $lvl) {
            AbstractApproval::create([
                'abstract_bill_id' => $bill3->id, 'level' => $lvl->level, 'approver_id' => $lvl->user_id,
                'status' => 'pending', 'due_at' => $lvl->time_unit === 'hours' ? now()->addHours($lvl->time_limit) : now()->addDays($lvl->time_limit),
            ]);
        }
    }

    /** items: array of [index => fractionOfQuantity] for the given bill. */
    private function fillBill(AbstractBill $bill, $items, array $fractions): void
    {
        $totalAmount = 0.0; $totalGst = 0.0; $totalRetention = 0.0;
        foreach ($fractions as $idx => $frac) {
            $item = $items[$idx];
            $qty = round((float) $item->quantity * $frac, 3);
            $prevQty = (float) $item->billItems()->whereHas('abstract', fn ($q) => $q->where('status', 'approved')->where('id', '<', $bill->id))->sum('qty');
            $amount = round($qty * (float) $item->rate, 2);
            $gst = round($amount * (float) $item->gst_percent / 100, 2);
            $ret = round($amount * (float) $item->retention_percent / 100, 2);
            AbstractBillItem::create([
                'abstract_bill_id' => $bill->id, 'work_order_item_id' => $item->id,
                'prev_qty' => $prevQty, 'qty' => $qty, 'rate' => $item->rate, 'amount' => $amount,
                'gst_percent' => $item->gst_percent, 'gst_amount' => $gst,
                'retention_percent' => $item->retention_percent, 'retention_amount' => $ret,
                'total' => round($amount + $gst - $ret, 2),
            ]);
            $totalAmount += $amount; $totalGst += $gst; $totalRetention += $ret;
        }
        $gross = round($totalAmount + $totalGst, 2);
        $bill->update([
            'total_amount' => round($totalAmount, 2), 'gst_amount' => round($totalGst, 2),
            'gross_amount' => $gross, 'retention_amount' => round($totalRetention, 2),
            'net_payable' => round($gross - $totalRetention, 2),
        ]);

        if ($bill->status === 'approved') {
            AbstractApproval::create([
                'abstract_bill_id' => $bill->id, 'level' => 1, 'approver_id' => $this->approverId(),
                'status' => 'approved', 'remarks' => 'Checked and approved', 'acted_at' => now()->subDays(15),
            ]);
        }
        BillEvent::create([
            'abstract_bill_id' => $bill->id, 'action' => 'created',
            'description' => "Abstract {$bill->abstract_number} created", 'actor_id' => $bill->submitted_by,
        ]);
    }

    private function approverId(): int
    {
        return User::where('username', 'rahul')->value('id');
    }

    /** BOQ rows exactly as in the provided Excel screenshot (image-2). */
    private function boqRows(): array
    {
        return [
            ['wbs_code' => 'PL0001-Bldg-1.1', 'description' => 'Excavation in Soil and in all.', 'unit' => 'Cum', 'quantity' => 1.00, 'rate' => 100.00, 'retention' => 0, 'gst' => 18.00],
            ['wbs_code' => 'PL0001-Bldg-1.2', 'description' => 'Shifting of stacked material from inside to the designated external location, including transportation and proper dumping.', 'unit' => 'Cum', 'quantity' => 1.00, 'rate' => 250.00, 'retention' => 5.00, 'gst' => 18.00],
            ['wbs_code' => 'PL0001-Bldg-1.3', 'description' => 'Excavation in Soil and in all types of strata which can be removed by bucket.', 'unit' => 'Cum', 'quantity' => 952.03, 'rate' => 350.00, 'retention' => 5.00, 'gst' => 0],
            ['wbs_code' => 'PL0001-Bldg-1.4', 'description' => 'Excavation in Hard Rock in all types of strata which can be removed by Needle and Control Blasting - Upto 5m Depth', 'unit' => 'Cum', 'quantity' => 634.69, 'rate' => 600.00, 'retention' => 0, 'gst' => 18.00],
            ['wbs_code' => 'PL0001-Bldg-1.5', 'description' => 'Depth - 5m to 8m', 'unit' => 'Cum', 'quantity' => 952.03, 'rate' => 800.00, 'retention' => 0, 'gst' => 18.00],
            ['wbs_code' => 'PL0001-Bldg-1.6', 'description' => 'Depth - above 8m', 'unit' => 'Cum', 'quantity' => 951.44, 'rate' => 950.00, 'retention' => 0, 'gst' => 18.00],
            ['wbs_code' => 'PL0001-Bldg-2.1', 'description' => 'M10 (1:3:6) grade for footings', 'unit' => 'Cum', 'quantity' => 15.00, 'rate' => 4500.00, 'retention' => 3.00, 'gst' => 18.00],
            ['wbs_code' => 'PL0001-Bldg-2.2', 'description' => 'M15 (1:2:4) grade for columns', 'unit' => 'Cum', 'quantity' => 25.00, 'rate' => 5200.00, 'retention' => 3.00, 'gst' => 18.00],
            ['wbs_code' => 'PL0001-Bldg-2.3', 'description' => 'M20 (1:1.5:3) grade for slabs', 'unit' => 'Cum', 'quantity' => 30.00, 'rate' => 5800.00, 'retention' => 3.00, 'gst' => 18.00],
            ['wbs_code' => 'PL0001-Bldg-3.1', 'description' => 'Supply of Reinforcement Steel (Fe-500)', 'unit' => 'MT', 'quantity' => 10.50, 'rate' => 58000.00, 'retention' => 5.00, 'gst' => 18.00],
            ['wbs_code' => 'PL0001-Bldg-3.2', 'description' => 'Fabrication & Installation', 'unit' => 'MT', 'quantity' => 10.50, 'rate' => 1500.00, 'retention' => 3.00, 'gst' => 18.00],
            ['wbs_code' => 'PL0001-Bldg-4.1', 'description' => 'First Class Brickwork in CM 1:6', 'unit' => 'Cum', 'quantity' => 120.00, 'rate' => 8500.00, 'retention' => 3.00, 'gst' => 12.00],
            ['wbs_code' => 'PL0001-Bldg-4.2', 'description' => 'Hollow Block Work', 'unit' => 'Cum', 'quantity' => 85.00, 'rate' => 7500.00, 'retention' => 3.00, 'gst' => 12.00],
            ['wbs_code' => 'PL0001-Bldg-5.1', 'description' => 'Internal Plaster 12mm thick', 'unit' => 'Sqm', 'quantity' => 450.00, 'rate' => 180.00, 'retention' => 2.50, 'gst' => 18.00],
            ['wbs_code' => 'PL0001-Bldg-5.2', 'description' => 'External Plaster 20mm thick', 'unit' => 'Sqm', 'quantity' => 320.00, 'rate' => 220.00, 'retention' => 2.50, 'gst' => 18.00],
        ];
    }
}
