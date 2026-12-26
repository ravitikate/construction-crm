<?php

namespace App\Http\Controllers;

use App\Models\Client;
use App\Models\CustomDashboard;
use App\Models\Project;
use App\Models\Subproject;
use App\Models\User;
use App\Models\Vendor;
use App\Modules\Billing\Models\AbstractApproval;
use App\Modules\Billing\Models\AbstractBill;
use App\Modules\Billing\Models\Budget;
use App\Modules\Billing\Models\OrderDateExtensionRequest;
use App\Modules\Billing\Models\Payment;
use App\Modules\Billing\Models\TaxBill;
use App\Modules\Billing\Models\TaxBillApproval;
use App\Modules\Billing\Models\WorkOrder;
use App\Modules\Purchase\Models\PurchaseOrder;
use App\Modules\Settings\Services\SettingsStore;
use App\Services\ActivityLogger;
use Carbon\Carbon;
use Illuminate\Http\Request;

class CustomDashboardController extends Controller
{
    public const FIELD_CATALOG = [
        ['key' => 'total_projects', 'label' => 'Total Projects', 'format' => 'count', 'group' => 'Projects & Orders', 'href' => '/projects'],
        ['key' => 'active_projects', 'label' => 'Active Projects', 'format' => 'count', 'group' => 'Projects & Orders', 'href' => '/projects'],
        ['key' => 'total_towers', 'label' => 'Total Towers', 'format' => 'count', 'group' => 'Projects & Orders', 'href' => '/projects'],
        ['key' => 'total_budget', 'label' => 'Total Budget', 'format' => 'currency', 'group' => 'Projects & Orders', 'href' => '/budgets'],
        ['key' => 'total_wo', 'label' => 'Total WO', 'format' => 'count', 'group' => 'Projects & Orders', 'href' => '/work-orders'],
        ['key' => 'open_wo', 'label' => 'Open WO', 'format' => 'count', 'group' => 'Projects & Orders', 'href' => '/work-orders'],
        ['key' => 'closed_wo', 'label' => 'Closed WO', 'format' => 'count', 'group' => 'Projects & Orders', 'href' => '/work-orders'],
        ['key' => 'total_wo_value', 'label' => 'Total WO Value', 'format' => 'currency', 'group' => 'Projects & Orders', 'href' => '/work-orders'],
        ['key' => 'total_po', 'label' => 'Total PO', 'format' => 'count', 'group' => 'Projects & Orders', 'href' => '/purchase-orders'],
        ['key' => 'total_po_value', 'label' => 'Total PO Value', 'format' => 'currency', 'group' => 'Projects & Orders', 'href' => '/purchase-orders'],
        ['key' => 'pending_extensions', 'label' => 'Pending Date Ext.', 'format' => 'count', 'group' => 'Projects & Orders', 'href' => '/work-orders'],

        ['key' => 'total_vendors', 'label' => 'Total Vendors', 'format' => 'count', 'group' => 'Entities', 'href' => '/vendors'],
        ['key' => 'total_clients', 'label' => 'Total Clients', 'format' => 'count', 'group' => 'Entities', 'href' => '/clients'],
        ['key' => 'total_members', 'label' => 'Total Members', 'format' => 'count', 'group' => 'Entities', 'href' => '/members'],

        ['key' => 'draft_abstracts', 'label' => 'Draft Abstracts', 'format' => 'count', 'group' => 'Abstracts', 'href' => '/bills?tab=abstract'],
        ['key' => 'current_abstract', 'label' => 'Current Abstract', 'format' => 'count', 'group' => 'Abstracts', 'href' => '/bills?tab=abstract'],
        ['key' => 'pending_abstract', 'label' => 'Pending Abstract', 'format' => 'count', 'group' => 'Abstracts', 'href' => '/bills?tab=abstract'],
        ['key' => 'total_due_abstract', 'label' => 'Total Due Abstract', 'format' => 'count', 'group' => 'Abstracts', 'href' => '/bills?tab=abstract'],

        ['key' => 'current_bills', 'label' => 'Current Bills', 'format' => 'count', 'group' => 'Bills', 'href' => '/bills?tab=bill'],
        ['key' => 'approved_bills', 'label' => 'Approved Bills', 'format' => 'count', 'group' => 'Bills', 'href' => '/bills?tab=bill'],
        ['key' => 'rejected_bills', 'label' => 'Rejected Bills', 'format' => 'count', 'group' => 'Bills', 'href' => '/bills?tab=bill'],
        ['key' => 'due_bills', 'label' => 'Due Bills', 'format' => 'count', 'group' => 'Bills', 'href' => '/accounts-queue'],
        ['key' => 'delay_bills', 'label' => 'Delay Bills', 'format' => 'count', 'group' => 'Bills', 'href' => '/accounts-queue'],

        ['key' => 'total_billed_value', 'label' => 'Total Billed (Gross)', 'format' => 'currency', 'group' => 'Payments & Deductions', 'href' => '/bills'],
        ['key' => 'total_gst', 'label' => 'Total GST', 'format' => 'currency', 'group' => 'Payments & Deductions', 'href' => '/bills'],
        ['key' => 'paid_amount', 'label' => 'Paid Amount', 'format' => 'currency', 'group' => 'Payments & Deductions', 'href' => '/accounts-queue'],
        ['key' => 'unpaid_amount', 'label' => 'Unpaid Amount', 'format' => 'currency', 'group' => 'Payments & Deductions', 'href' => '/accounts-queue'],
        ['key' => 'pending_amount', 'label' => 'Pending Amount', 'format' => 'currency', 'group' => 'Payments & Deductions', 'href' => '/bills'],
        ['key' => 'total_retention', 'label' => 'Total Retention', 'format' => 'currency', 'group' => 'Payments & Deductions', 'href' => '/bills'],
        ['key' => 'total_hold', 'label' => 'Active Hold Amount', 'format' => 'currency', 'group' => 'Payments & Deductions', 'href' => '/bills'],
        ['key' => 'total_debit', 'label' => 'Total Debits', 'format' => 'currency', 'group' => 'Payments & Deductions', 'href' => '/bills'],
        ['key' => 'total_advance_recovery', 'label' => 'Advance Recovery', 'format' => 'currency', 'group' => 'Payments & Deductions', 'href' => '/bills'],

        ['key' => 'in_tat', 'label' => 'In-TAT', 'format' => 'count', 'group' => 'TAT & Compliance', 'href' => '/billing-delay'],
        ['key' => 'over_tat', 'label' => 'Over-TAT', 'format' => 'count', 'group' => 'TAT & Compliance', 'href' => '/billing-delay'],
        ['key' => 'timely_approved', 'label' => 'Timely Approved', 'format' => 'count', 'group' => 'TAT & Compliance', 'href' => '/bills?tab=bill'],
        ['key' => 'delay_approved', 'label' => 'Delayed Approved', 'format' => 'count', 'group' => 'TAT & Compliance', 'href' => '/bills?tab=bill'],
        ['key' => 'timely_paid', 'label' => 'Timely Paid', 'format' => 'count', 'group' => 'TAT & Compliance', 'href' => '/accounts-queue'],
        ['key' => 'delay_paid', 'label' => 'Delayed Paid', 'format' => 'count', 'group' => 'TAT & Compliance', 'href' => '/accounts-queue'],
    ];

    public const CHART_CATALOG = [
        ['key' => 'fy_paid', 'label' => 'FY Timely Paid vs Delayed Paid', 'series_a' => 'Timely Paid', 'series_b' => 'Delayed Paid'],
        ['key' => 'fy_approved', 'label' => 'FY Timely Approved vs Delayed Approved', 'series_a' => 'Timely Approved', 'series_b' => 'Delayed Approved'],
        ['key' => 'fy_tat', 'label' => 'FY In-TAT vs Over-TAT', 'series_a' => 'In-TAT', 'series_b' => 'Over-TAT'],
        ['key' => 'fy_billed_vs_paid', 'label' => 'FY Billed vs Paid Amount (₹)', 'series_a' => 'Billed (₹)', 'series_b' => 'Paid (₹)'],
        ['key' => 'fy_wo_vs_po', 'label' => 'FY Work Orders vs Purchase Orders', 'series_a' => 'Work Orders', 'series_b' => 'Purchase Orders'],
        ['key' => 'fy_abstract_vs_bill', 'label' => 'FY Abstracts vs Tax Bills Submitted', 'series_a' => 'Abstracts', 'series_b' => 'Tax Bills'],
    ];

    public const TABLE_CATALOG = [
        ['key' => 'due_bills', 'label' => 'Due & Delayed Bills (Payment Duration)'],
        ['key' => 'pending_abstracts', 'label' => 'Pending Abstracts'],
        ['key' => 'recent_payments', 'label' => 'Recent Payments'],
        ['key' => 'vendor_summary', 'label' => 'Top Vendors Summary'],
        ['key' => 'project_summary', 'label' => 'Projects Overview'],
        ['key' => 'work_orders_status', 'label' => 'Work Orders & Expected Dates'],
    ];

    private function fyStartMonth(): int
    {
        $val = (int) SettingsStore::get('display', 'fy_start_month', 4);
        return ($val >= 1 && $val <= 12) ? $val : 4;
    }

    private function fyRange(int $startMonth, ?string $fyParam = null): array
    {
        $now = Carbon::now();
        if ($fyParam && preg_match('/^(\d{4})/', $fyParam, $m)) {
            $startYear = (int) $m[1];
        } else {
            $startYear = $now->month >= $startMonth ? $now->year : ($now->year - 1);
        }

        $start = Carbon::create($startYear, $startMonth, 1)->startOfDay();
        $end = $start->copy()->addYear()->subDay()->endOfDay();
        $label = $startMonth === 1
            ? "FY {$startYear}"
            : sprintf('FY %d-%02d', $startYear, ($startYear + 1) % 100);

        $months = [];
        for ($i = 0; $i < 12; $i++) {
            $m = $start->copy()->addMonths($i);
            $months[] = [
                'key' => $m->format('Y-m'),
                'label' => $m->format('M'),
                'year' => $m->year,
            ];
        }

        $options = [];
        $currentFyStartYear = $now->month >= $startMonth ? $now->year : ($now->year - 1);
        for ($y = $currentFyStartYear - 2; $y <= $currentFyStartYear + 1; $y++) {
            $options[] = $startMonth === 1
                ? ['value' => (string) $y, 'label' => "FY {$y}"]
                : ['value' => (string) $y, 'label' => sprintf('FY %d-%02d', $y, ($y + 1) % 100)];
        }

        return [
            'start' => $start,
            'end' => $end,
            'label' => $label,
            'start_year' => $startYear,
            'start_month' => $startMonth,
            'months' => $months,
            'options' => $options,
        ];
    }

    private function parsePaymentDays(?string $duration): int
    {
        if (! $duration) {
            return 30;
        }
        if (preg_match('/(\d+)/', $duration, $m)) {
            return max(0, (int) $m[1]);
        }
        return 30;
    }

    public function index()
    {
        $startMonth = $this->fyStartMonth();
        $fy = $this->fyRange($startMonth);

        return response()->json([
            'dashboards' => CustomDashboard::orderByDesc('is_default')->orderBy('id')->get(),
            'fy_start_month' => $startMonth,
            'fy_label' => $fy['label'],
            'catalog' => [
                'fields' => self::FIELD_CATALOG,
                'charts' => self::CHART_CATALOG,
                'tables' => self::TABLE_CATALOG,
            ],
        ]);
    }

    public function store(Request $request)
    {
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'description' => 'nullable|string|max:500',
            'is_default' => 'nullable|boolean',
            'config' => 'required|array',
            'config.widgets' => 'required|array',
        ]);

        if (! empty($data['is_default'])) {
            CustomDashboard::query()->update(['is_default' => false]);
        }

        $dashboard = CustomDashboard::create([
            'name' => $data['name'],
            'description' => $data['description'] ?? null,
            'is_default' => (bool) ($data['is_default'] ?? false),
            'fy_start_month' => $this->fyStartMonth(),
            'config' => $data['config'],
            'created_by' => $request->user()->id,
        ]);

        ActivityLogger::log('custom_dashboard.created', "Custom dashboard '{$dashboard->name}' created", $dashboard);

        return response()->json($dashboard, 201);
    }

    public function update(Request $request, CustomDashboard $customDashboard)
    {
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'description' => 'nullable|string|max:500',
            'is_default' => 'nullable|boolean',
            'config' => 'required|array',
            'config.widgets' => 'required|array',
        ]);

        if (! empty($data['is_default'])) {
            CustomDashboard::where('id', '!=', $customDashboard->id)->update(['is_default' => false]);
        }

        $customDashboard->update([
            'name' => $data['name'],
            'description' => $data['description'] ?? null,
            'is_default' => array_key_exists('is_default', $data) ? (bool) $data['is_default'] : $customDashboard->is_default,
            'config' => $data['config'],
        ]);

        ActivityLogger::log('custom_dashboard.updated', "Custom dashboard '{$customDashboard->name}' updated", $customDashboard);

        return response()->json($customDashboard->fresh());
    }

    public function destroy(CustomDashboard $customDashboard)
    {
        $name = $customDashboard->name;
        $wasDefault = $customDashboard->is_default;
        $customDashboard->delete();

        if ($wasDefault) {
            $next = CustomDashboard::orderBy('id')->first();
            $next?->update(['is_default' => true]);
        }

        ActivityLogger::log('custom_dashboard.deleted', "Custom dashboard '{$name}' deleted");

        return response()->json(['message' => 'Dashboard deleted']);
    }

    public function setDefault(CustomDashboard $customDashboard)
    {
        CustomDashboard::query()->update(['is_default' => false]);
        $customDashboard->update(['is_default' => true]);

        return response()->json($customDashboard->fresh());
    }

    public function updateFy(Request $request)
    {
        $data = $request->validate([
            'fy_start_month' => 'required|integer|min:1|max:12',
        ]);

        SettingsStore::put('display', 'fy_start_month', (int) $data['fy_start_month']);
        CustomDashboard::query()->update(['fy_start_month' => (int) $data['fy_start_month']]);

        $fy = $this->fyRange((int) $data['fy_start_month']);
        ActivityLogger::log('custom_dashboard.fy_updated', "Financial Year start month set to {$data['fy_start_month']} ({$fy['label']})");

        return response()->json([
            'fy_start_month' => (int) $data['fy_start_month'],
            'fy_label' => $fy['label'],
            'options' => $fy['options'],
        ]);
    }

    public function metrics(Request $request)
    {
        $startMonth = $this->fyStartMonth();
        $fy = $this->fyRange($startMonth, $request->query('fy'));
        $today = Carbon::now()->startOfDay();

        // ── Projects, Entities & Orders (automatically scoped to logged-in company via TenantScope) ──
        $authUser = $request->user();
        $tenantId = ($authUser && ! $authUser->isSuperAdmin()) ? $authUser->tenant_id : null;

        $totalProjects = Project::count();
        $activeProjects = Project::where('is_active', true)->count();
        $totalTowers = Subproject::count();
        $totalVendors = Vendor::count();
        $totalClients = Client::count();
        $totalMembers = User::whereIn('user_type', ['employee', 'admin'])
            ->when($tenantId, fn ($q) => $q->where('tenant_id', $tenantId))
            ->count();

        $projectIds = Project::pluck('id');
        $woQuery = fn () => WorkOrder::whereIn('project_id', $projectIds);
        $poQuery = fn () => PurchaseOrder::whereIn('project_id', $projectIds);

        $totalBudget = class_exists(Budget::class)
            ? (float) Budget::whereIn('project_id', $projectIds)->where('status', 'validated')->sum('total_amount')
            : 0.0;
        $totalWo = class_exists(WorkOrder::class) ? $woQuery()->count() : 0;
        $closedWo = class_exists(WorkOrder::class) ? $woQuery()->where('status', 'closed')->count() : 0;
        $openWo = max(0, $totalWo - $closedWo);
        $totalWoValue = class_exists(WorkOrder::class) ? (float) $woQuery()->sum('total_amount') : 0.0;
        $totalPo = class_exists(PurchaseOrder::class) ? $poQuery()->count() : 0;
        $totalPoValue = class_exists(PurchaseOrder::class) ? (float) $poQuery()->sum('total_amount') : 0.0;
        $woIds = class_exists(WorkOrder::class) ? $woQuery()->pluck('id') : collect();
        $poIds = class_exists(PurchaseOrder::class) ? $poQuery()->pluck('id') : collect();
        $pendingExtensions = class_exists(OrderDateExtensionRequest::class)
            ? OrderDateExtensionRequest::where('status', 'pending')
                ->where(function ($q) use ($woIds, $poIds) {
                    $q->where(fn ($w) => $w->where('order_type', 'work_order')->whereIn('order_id', $woIds))
                        ->orWhere(fn ($p) => $p->where('order_type', 'purchase_order')->whereIn('order_id', $poIds));
                })->count()
            : 0;

        // ── Abstracts (scoped to this company's work orders) ──
        $abstractBills = AbstractBill::with([
            'workOrder:id,order_number,payment_duration,vendor_id,project_id',
            'workOrder.vendor:id,name',
            'workOrder.project:id,name',
            'invoices:id,abstract_bill_id,invoice_date,updated_at,created_at',
            'taxBills:id,abstract_bill_id,bill_number,invoice_number,invoice_date,submitted_at,status,total_amount,updated_at',
            'payments:id,abstract_bill_id,amount,payment_date',
            'approvals:id,abstract_bill_id,level,status,due_at,acted_at',
        ])->whereIn('work_order_id', $woIds)->get();
        $abstractBillIds = $abstractBills->pluck('id');
        $taxBillIds = $abstractBills->flatMap(fn ($ab) => $ab->taxBills->pluck('id'))->values();

        $currentAbstract = $abstractBills->whereIn('status', ['draft', 'in_approval', 'abstract_approved'])->count();
        $pendingAbstract = $abstractBills->where('status', 'in_approval')->count();
        $totalDueAbstract = 0;

        $currentBills = 0;
        $dueBills = 0;
        $delayBills = 0;

        $paidAmount = 0.0;
        $unpaidAmount = 0.0;
        $pendingAmount = 0.0;

        $timelyPaid = 0;
        $delayPaid = 0;
        $timelyApproved = 0;
        $delayApproved = 0;
        $inTat = 0;
        $overTat = 0;

        // Initialize FY monthly chart buckets
        $fyPaidBuckets = [];
        $fyApprovedBuckets = [];
        $fyTatBuckets = [];
        $fyBilledPaidBuckets = [];
        $fyWoPoBuckets = [];
        $fyAbsBillBuckets = [];
        foreach ($fy['months'] as $m) {
            $fyPaidBuckets[$m['key']] = ['label' => $m['label'], 'a' => 0, 'b' => 0];
            $fyApprovedBuckets[$m['key']] = ['label' => $m['label'], 'a' => 0, 'b' => 0];
            $fyTatBuckets[$m['key']] = ['label' => $m['label'], 'a' => 0, 'b' => 0];
            $fyBilledPaidBuckets[$m['key']] = ['label' => $m['label'], 'a' => 0, 'b' => 0];
            $fyWoPoBuckets[$m['key']] = ['label' => $m['label'], 'a' => 0, 'b' => 0];
            $fyAbsBillBuckets[$m['key']] = ['label' => $m['label'], 'a' => 0, 'b' => 0];
        }

        $draftAbstracts = $abstractBills->where('status', 'draft')->count();
        $approvedBills = $abstractBills->where('status', 'approved')->count();
        $rejectedBills = $abstractBills->where('status', 'rejected')->count();
        $totalRetention = (float) $abstractBills->where('status', '!=', 'rejected')->sum('retention_amount');
        $totalHold = (float) $abstractBills->where('status', '!=', 'rejected')->sum('hold_amount');
        $totalDebit = (float) $abstractBills->where('status', '!=', 'rejected')->sum('debit_amount');
        $totalAdvanceRecovery = (float) $abstractBills->where('status', '!=', 'rejected')->sum('advance_recovery');
        $totalGst = (float) $abstractBills->where('status', '!=', 'rejected')->sum('gst_amount');
        $totalBilledValue = (float) $abstractBills->where('status', '!=', 'rejected')->sum('gross_amount');

        // Fill FY WO vs PO monthly buckets
        foreach ($woQuery()->get(['id', 'order_date', 'created_at']) as $woRow) {
            $d = $woRow->order_date ? Carbon::parse($woRow->order_date) : Carbon::parse($woRow->created_at);
            if ($d->between($fy['start'], $fy['end']) && isset($fyWoPoBuckets[$d->format('Y-m')])) {
                $fyWoPoBuckets[$d->format('Y-m')]['a']++;
            }
        }
        if (class_exists(PurchaseOrder::class)) {
            foreach ($poQuery()->get(['id', 'order_date', 'created_at']) as $poRow) {
                $d = $poRow->order_date ? Carbon::parse($poRow->order_date) : Carbon::parse($poRow->created_at);
                if ($d->between($fy['start'], $fy['end']) && isset($fyWoPoBuckets[$d->format('Y-m')])) {
                    $fyWoPoBuckets[$d->format('Y-m')]['b']++;
                }
            }
        }

        $dueBillRows = [];
        $pendingAbstractRows = [];

        foreach ($abstractBills as $ab) {
            $net = (float) $ab->net_payable;
            $paid = (float) $ab->payments->sum('amount');
            $balance = max(0, $net - $paid);
            $durationDays = $this->parsePaymentDays($ab->workOrder?->payment_duration);

            $absDate = $ab->bill_date ? Carbon::parse($ab->bill_date) : Carbon::parse($ab->created_at);
            if ($absDate->between($fy['start'], $fy['end']) && isset($fyAbsBillBuckets[$absDate->format('Y-m')])) {
                $fyAbsBillBuckets[$absDate->format('Y-m')]['a']++;
                if ($ab->status !== 'rejected') {
                    $fyBilledPaidBuckets[$absDate->format('Y-m')]['a'] += round((float) $ab->gross_amount, 2);
                }
            }
            foreach ($ab->payments as $payRow) {
                $pd = Carbon::parse($payRow->payment_date);
                if ($pd->between($fy['start'], $fy['end']) && isset($fyBilledPaidBuckets[$pd->format('Y-m')])) {
                    $fyBilledPaidBuckets[$pd->format('Y-m')]['b'] += round((float) $payRow->amount, 2);
                }
            }

            if ($ab->status === 'approved') {
                $paidAmount += $paid;
                $unpaidAmount += $balance;
            } elseif (! in_array($ab->status, ['rejected', 'draft'])) {
                $pendingAmount += $net;
            }

            // Abstract pending / overdue check
            if ($ab->status === 'in_approval') {
                $pendingApproval = $ab->approvals->firstWhere('status', 'pending');
                $isOverdue = $pendingApproval?->due_at && Carbon::parse($pendingApproval->due_at)->lt(Carbon::now());
                if ($isOverdue) {
                    $totalDueAbstract++;
                }
                $pendingAbstractRows[] = [
                    'id' => $ab->id,
                    'abstract_number' => $ab->abstract_number,
                    'ra_no' => $ab->ra_no,
                    'project' => $ab->workOrder?->project?->name ?? '—',
                    'vendor' => $ab->workOrder?->vendor?->name ?? '—',
                    'amount' => $net,
                    'due_at' => $pendingApproval?->due_at?->toDateTimeString(),
                    'is_overdue' => (bool) $isOverdue,
                ];
            }

            // Tax Bill / Payment Duration due date calculation
            $tb = $ab->taxBills->sortByDesc('id')->first();
            $latestInvoice = $ab->invoices->sortByDesc('updated_at')->first();
            if ($tb) {
                $currentBills++;
                $tbSubDate = $tb->submitted_at ? Carbon::parse($tb->submitted_at) : ($tb->invoice_date ? Carbon::parse($tb->invoice_date) : null);
                if ($tbSubDate && $tbSubDate->between($fy['start'], $fy['end']) && isset($fyAbsBillBuckets[$tbSubDate->format('Y-m')])) {
                    $fyAbsBillBuckets[$tbSubDate->format('Y-m')]['b']++;
                }

                // Due start date = latest vendor-submitted tax invoice date or last vendor-modified invoice date
                $candidates = array_filter([
                    $tb->submitted_at,
                    $latestInvoice?->updated_at,
                    $tb->updated_at && $tb->status === 'in_approval' ? null : null,
                ]);
                $startDate = ! empty($candidates)
                    ? Carbon::parse(collect($candidates)->max())->startOfDay()
                    : ($tb->invoice_date ? Carbon::parse($tb->invoice_date)->startOfDay() : Carbon::parse($ab->bill_date)->startOfDay());

                $dueDate = $startDate->copy()->addDays($durationDays);
                $daysDiff = $today->diffInDays($dueDate, false); // negative = overdue

                if ($ab->status === 'approved' && $balance > 0.01) {
                    if ($daysDiff < 0) {
                        $delayBills++;
                    } else {
                        $dueBills++;
                    }

                    $dueBillRows[] = [
                        'id' => $ab->id,
                        'bill_number' => $tb->bill_number,
                        'invoice_number' => $tb->invoice_number,
                        'project' => $ab->workOrder?->project?->name ?? '—',
                        'vendor' => $ab->workOrder?->vendor?->name ?? '—',
                        'invoice_submitted_at' => $startDate->toDateString(),
                        'payment_duration_days' => $durationDays,
                        'due_date' => $dueDate->toDateString(),
                        'days_diff' => (int) $daysDiff,
                        'balance' => $balance,
                        'net_payable' => $net,
                        'is_delayed' => $daysDiff < 0,
                    ];
                } elseif ($tb->status === 'in_approval' && $daysDiff < 0) {
                    $delayBills++;
                    $dueBillRows[] = [
                        'id' => $ab->id,
                        'bill_number' => $tb->bill_number,
                        'invoice_number' => $tb->invoice_number,
                        'project' => $ab->workOrder?->project?->name ?? '—',
                        'vendor' => $ab->workOrder?->vendor?->name ?? '—',
                        'invoice_submitted_at' => $startDate->toDateString(),
                        'payment_duration_days' => $durationDays,
                        'due_date' => $dueDate->toDateString(),
                        'days_diff' => (int) $daysDiff,
                        'balance' => $balance,
                        'net_payable' => $net,
                        'is_delayed' => true,
                    ];
                }

                // Timely vs Delayed Paid (monthly FY chart)
                foreach ($ab->payments as $p) {
                    $pDate = Carbon::parse($p->payment_date)->startOfDay();
                    $isTimely = $pDate->lte($dueDate);
                    if ($isTimely) {
                        $timelyPaid++;
                    } else {
                        $delayPaid++;
                    }
                    if ($pDate->between($fy['start'], $fy['end'])) {
                        $key = $pDate->format('Y-m');
                        if (isset($fyPaidBuckets[$key])) {
                            $fyPaidBuckets[$key][$isTimely ? 'a' : 'b']++;
                        }
                    }
                }
            }
        }

        // ── Approval TAT & Timely vs Delayed Approved (scoped to this company) ──
        $allAbstractApprovals = AbstractApproval::whereIn('abstract_bill_id', $abstractBillIds)
            ->get(['id', 'status', 'due_at', 'acted_at', 'created_at']);
        foreach ($allAbstractApprovals as $ap) {
            $refDate = $ap->acted_at ? Carbon::parse($ap->acted_at) : ($ap->created_at ? Carbon::parse($ap->created_at) : Carbon::now());
            $inRange = $refDate->between($fy['start'], $fy['end']);
            $key = $refDate->format('Y-m');

            $hasDue = (bool) $ap->due_at;
            $isTimely = ! $hasDue || ($ap->acted_at
                ? Carbon::parse($ap->acted_at)->lte(Carbon::parse($ap->due_at))
                : Carbon::now()->lte(Carbon::parse($ap->due_at)));

            if ($ap->status === 'approved') {
                if ($isTimely) {
                    $timelyApproved++;
                } else {
                    $delayApproved++;
                }
                if ($inRange && isset($fyApprovedBuckets[$key])) {
                    $fyApprovedBuckets[$key][$isTimely ? 'a' : 'b']++;
                }
            }

            if ($isTimely) {
                $inTat++;
            } else {
                $overTat++;
            }
            if ($inRange && isset($fyTatBuckets[$key])) {
                $fyTatBuckets[$key][$isTimely ? 'a' : 'b']++;
            }
        }

        $allTaxApprovals = TaxBillApproval::whereIn('tax_bill_id', $taxBillIds)
            ->get(['id', 'status', 'acted_at', 'created_at']);
        foreach ($allTaxApprovals as $ap) {
            if ($ap->status !== 'approved') {
                continue;
            }
            $refDate = $ap->acted_at ? Carbon::parse($ap->acted_at) : Carbon::now();
            $createdAt = $ap->created_at ? Carbon::parse($ap->created_at) : $refDate;
            $isTimely = $createdAt->diffInHours($refDate) <= 48; // 48h default TAT for tax bill level
            if ($isTimely) {
                $timelyApproved++;
                $inTat++;
            } else {
                $delayApproved++;
                $overTat++;
            }
            if ($refDate->between($fy['start'], $fy['end'])) {
                $key = $refDate->format('Y-m');
                if (isset($fyApprovedBuckets[$key])) {
                    $fyApprovedBuckets[$key][$isTimely ? 'a' : 'b']++;
                }
                if (isset($fyTatBuckets[$key])) {
                    $fyTatBuckets[$key][$isTimely ? 'a' : 'b']++;
                }
            }
        }

        $recentPayments = Payment::with(['abstract.workOrder.vendor:id,name', 'abstract.taxBills:id,abstract_bill_id,bill_number'])
            ->whereIn('abstract_bill_id', $abstractBillIds)
            ->latest('payment_date')
            ->latest('id')
            ->limit(10)
            ->get()
            ->map(function ($p) {
                $tb = $p->abstract?->taxBills?->sortByDesc('id')->first();
                return [
                    'id' => $p->id,
                    'bill_id' => $p->abstract_bill_id,
                    'bill_number' => $tb?->bill_number ?? $p->abstract?->abstract_number ?? '—',
                    'vendor' => $p->abstract?->workOrder?->vendor?->name ?? '—',
                    'payment_date' => $p->payment_date?->toDateString(),
                    'amount' => (float) $p->amount,
                    'mode' => $p->mode,
                    'payment_type' => $p->payment_type,
                ];
            })->values();

        // Sort due bills with most overdue first
        usort($dueBillRows, fn ($a, $b) => $a['days_diff'] <=> $b['days_diff']);

        // ── Vendor Summary Table ──
        $vendorRows = Vendor::orderBy('name')->get(['id', 'name'])->map(function ($v) use ($abstractBills) {
            $woCount = WorkOrder::where('vendor_id', $v->id)->count();
            $woVal = (float) WorkOrder::where('vendor_id', $v->id)->sum('total_amount');
            $vBills = $abstractBills->filter(fn ($ab) => (int) ($ab->workOrder?->vendor_id) === (int) $v->id);
            $billed = (float) $vBills->where('status', '!=', 'rejected')->sum('gross_amount');
            $paid = (float) $vBills->sum(fn ($ab) => $ab->payments->sum('amount'));
            $netApproved = (float) $vBills->where('status', 'approved')->sum('net_payable');
            return [
                'id' => $v->id,
                'name' => $v->name,
                'wo_count' => $woCount,
                'wo_value' => round($woVal, 2),
                'bills_count' => $vBills->count(),
                'billed' => round($billed, 2),
                'paid' => round($paid, 2),
                'balance' => round(max(0, $netApproved - $paid), 2),
            ];
        })->sortByDesc('wo_value')->values()->all();

        // ── Project Overview Table ──
        $projectRows = Project::orderBy('name')->get(['id', 'name', 'short_code', 'is_active'])->map(function ($p) use ($abstractBills) {
            $towers = Subproject::where('project_id', $p->id)->count();
            $budget = class_exists(Budget::class) ? (float) Budget::where('project_id', $p->id)->where('status', 'validated')->sum('total_amount') : 0.0;
            $woVal = (float) WorkOrder::where('project_id', $p->id)->sum('total_amount');
            $pBills = $abstractBills->filter(fn ($ab) => (int) ($ab->workOrder?->project_id) === (int) $p->id);
            $paid = (float) $pBills->sum(fn ($ab) => $ab->payments->sum('amount'));
            $netApproved = (float) $pBills->where('status', 'approved')->sum('net_payable');
            return [
                'id' => $p->id,
                'name' => $p->name,
                'short_code' => $p->short_code,
                'is_active' => (bool) $p->is_active,
                'towers' => $towers,
                'budget' => round($budget, 2),
                'wo_value' => round($woVal, 2),
                'paid' => round($paid, 2),
                'balance' => round(max(0, $netApproved - $paid), 2),
            ];
        })->values()->all();

        // ── Work Orders Status Table (scoped to this company) ──
        $woRows = $woQuery()->with(['vendor:id,name', 'project:id,name', 'abstracts.payments:id,abstract_bill_id,amount'])
            ->latest('id')
            ->limit(15)
            ->get()
            ->map(function ($w) {
                $billed = (float) $w->abstracts->where('status', '!=', 'rejected')->sum('gross_amount');
                $paid = (float) $w->abstracts->sum(fn ($ab) => $ab->payments->sum('amount'));
                return [
                    'id' => $w->id,
                    'order_number' => $w->order_number,
                    'vendor' => $w->vendor?->name ?? '—',
                    'project' => $w->project?->name ?? '—',
                    'payment_duration' => $w->payment_duration ?: '30 days',
                    'expected_date' => $w->expected_date?->toDateString(),
                    'total_amount' => (float) $w->total_amount,
                    'billed' => round($billed, 2),
                    'paid' => round($paid, 2),
                    'status' => $w->status,
                ];
            })->values()->all();

        $defaultDashboard = CustomDashboard::orderByDesc('is_default')->orderBy('id')->first();

        return response()->json([
            'dashboard' => $defaultDashboard,
            'dashboards' => CustomDashboard::orderByDesc('is_default')->orderBy('id')->get(['id', 'name', 'description', 'is_default']),
            'fy' => [
                'label' => $fy['label'],
                'start_year' => $fy['start_year'],
                'start_month' => $fy['start_month'],
                'options' => $fy['options'],
            ],
            'metrics' => [
                'total_projects' => $totalProjects,
                'active_projects' => $activeProjects,
                'total_towers' => $totalTowers,
                'total_vendors' => $totalVendors,
                'total_clients' => $totalClients,
                'total_members' => $totalMembers,
                'total_budget' => round($totalBudget, 2),
                'total_wo' => $totalWo,
                'open_wo' => $openWo,
                'closed_wo' => $closedWo,
                'total_wo_value' => round($totalWoValue, 2),
                'total_po' => $totalPo,
                'total_po_value' => round($totalPoValue, 2),
                'pending_extensions' => $pendingExtensions,
                'draft_abstracts' => $draftAbstracts,
                'current_abstract' => $currentAbstract,
                'pending_abstract' => $pendingAbstract,
                'total_due_abstract' => $totalDueAbstract,
                'current_bills' => $currentBills,
                'approved_bills' => $approvedBills,
                'rejected_bills' => $rejectedBills,
                'due_bills' => $dueBills,
                'delay_bills' => $delayBills,
                'total_billed_value' => round($totalBilledValue, 2),
                'total_gst' => round($totalGst, 2),
                'paid_amount' => round($paidAmount, 2),
                'unpaid_amount' => round($unpaidAmount, 2),
                'pending_amount' => round($pendingAmount, 2),
                'total_retention' => round($totalRetention, 2),
                'total_hold' => round($totalHold, 2),
                'total_debit' => round($totalDebit, 2),
                'total_advance_recovery' => round($totalAdvanceRecovery, 2),
                'in_tat' => $inTat,
                'over_tat' => $overTat,
                'timely_approved' => $timelyApproved,
                'delay_approved' => $delayApproved,
                'timely_paid' => $timelyPaid,
                'delay_paid' => $delayPaid,
            ],
            'charts' => [
                'fy_paid' => [
                    'title' => 'Timely Paid vs Delayed Paid',
                    'series_a' => 'Timely Paid',
                    'series_b' => 'Delayed Paid',
                    'color_a' => 'var(--green)',
                    'color_b' => 'var(--red)',
                    'points' => array_values($fyPaidBuckets),
                ],
                'fy_approved' => [
                    'title' => 'Timely Approved vs Delayed Approved',
                    'series_a' => 'Timely Approved',
                    'series_b' => 'Delayed Approved',
                    'color_a' => '#3b82f6',
                    'color_b' => '#f97316',
                    'points' => array_values($fyApprovedBuckets),
                ],
                'fy_tat' => [
                    'title' => 'In-TAT vs Over-TAT',
                    'series_a' => 'In-TAT',
                    'series_b' => 'Over-TAT',
                    'color_a' => '#38bdf8',
                    'color_b' => 'var(--red)',
                    'points' => array_values($fyTatBuckets),
                ],
                'fy_billed_vs_paid' => [
                    'title' => 'FY Billed vs Paid Amount (₹)',
                    'series_a' => 'Billed (₹)',
                    'series_b' => 'Paid (₹)',
                    'color_a' => '#a855f7',
                    'color_b' => 'var(--green)',
                    'format' => 'currency',
                    'points' => array_values($fyBilledPaidBuckets),
                ],
                'fy_wo_vs_po' => [
                    'title' => 'FY Work Orders vs Purchase Orders',
                    'series_a' => 'Work Orders',
                    'series_b' => 'Purchase Orders',
                    'color_a' => '#f59e0b',
                    'color_b' => '#06b6d4',
                    'points' => array_values($fyWoPoBuckets),
                ],
                'fy_abstract_vs_bill' => [
                    'title' => 'FY Abstracts vs Tax Bills Submitted',
                    'series_a' => 'Abstracts',
                    'series_b' => 'Tax Bills',
                    'color_a' => '#6366f1',
                    'color_b' => '#10b981',
                    'points' => array_values($fyAbsBillBuckets),
                ],
            ],
            'tables' => [
                'due_bills' => $dueBillRows,
                'pending_abstracts' => $pendingAbstractRows,
                'recent_payments' => $recentPayments,
                'vendor_summary' => $vendorRows,
                'project_summary' => $projectRows,
                'work_orders_status' => $woRows,
            ],
            'catalog' => [
                'fields' => self::FIELD_CATALOG,
                'charts' => self::CHART_CATALOG,
                'tables' => self::TABLE_CATALOG,
            ],
        ]);
    }
}
