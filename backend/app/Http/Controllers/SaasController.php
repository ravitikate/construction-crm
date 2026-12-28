<?php

namespace App\Http\Controllers;

use App\Models\ActivityLog;
use App\Models\Role;
use App\Models\SaasCoupon;
use App\Models\SaasInvoice;
use App\Models\SaasPlan;
use App\Models\SaasTenant;
use App\Models\User;
use App\Modules\Settings\Services\SettingsStore;
use App\Services\ActivityLogger;
use App\Support\ModuleRegistry;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * Super Admin SaaS Control Plane:
 *  - Companies / Workspaces (create, edit, activate, suspend, custom domain, per-company modules)
 *  - Subscription Plans & Add-ons (monthly/yearly price, trials, limits, included modules)
 *  - Coupons (percent / flat, expiry, usage limits)
 *  - Billing Invoices (record payments via Stripe, Razorpay, Bank Transfer)
 *  - Payment Gateway Settings (Stripe, Razorpay, Bank Transfer)
 *  - Global Module Registry overview
 */
class SaasController extends Controller
{
    private function assertSuperAdmin(Request $request): void
    {
        $user = $request->user();
        abort_unless(
            $user && $user->isSuperAdmin(),
            403,
            'Super Admin access is required for SaaS Control.'
        );
    }

    public function overview(Request $request)
    {
        $this->assertSuperAdmin($request);

        $tenants = SaasTenant::with('plan:id,name,monthly_price,yearly_price,modules')
            ->latest('id')
            ->get()
            ->map(function ($t) {
                $t->setAttribute('has_login', $t->owner_email ? User::where('email', $t->owner_email)->exists() : false);
                $t->setAttribute('users_count', User::where('tenant_id', $t->id)->count());
                $t->setAttribute('projects_count', \App\Models\Project::withoutGlobalScopes()->where('tenant_id', $t->id)->count());
                $t->setAttribute('invoices_count', SaasInvoice::where('tenant_id', $t->id)->count());
                return $t;
            });
        $plans = SaasPlan::withCount('tenants')->orderBy('monthly_price')->get()->map(function ($p) {
            $p->setAttribute('invoices_count', SaasInvoice::where('plan_id', $p->id)->count());
            return $p;
        });
        $coupons = SaasCoupon::latest('id')->get();
        $invoices = SaasInvoice::with(['tenant:id,company_name', 'plan:id,name'])
            ->latest('id')
            ->limit(100)
            ->get();

        $gateways = [
            'stripe_enabled' => (bool) SettingsStore::get('saas_gateways', 'stripe_enabled', false),
            'stripe_mode' => (string) SettingsStore::get('saas_gateways', 'stripe_mode', 'test'),
            'stripe_key' => (string) SettingsStore::get('saas_gateways', 'stripe_key', ''),
            'stripe_secret' => SettingsStore::get('saas_gateways', 'stripe_secret', '') ? '••••••••' : '',
            'stripe_webhook_secret' => SettingsStore::get('saas_gateways', 'stripe_webhook_secret', '') ? '••••••••' : '',

            'razorpay_enabled' => (bool) SettingsStore::get('saas_gateways', 'razorpay_enabled', false),
            'razorpay_mode' => (string) SettingsStore::get('saas_gateways', 'razorpay_mode', 'test'),
            'razorpay_key' => (string) SettingsStore::get('saas_gateways', 'razorpay_key', ''),
            'razorpay_secret' => SettingsStore::get('saas_gateways', 'razorpay_secret', '') ? '••••••••' : '',
            'razorpay_webhook_secret' => SettingsStore::get('saas_gateways', 'razorpay_webhook_secret', '') ? '••••••••' : '',

            'phonepe_enabled' => (bool) SettingsStore::get('saas_gateways', 'phonepe_enabled', false),
            'phonepe_env' => (string) SettingsStore::get('saas_gateways', 'phonepe_env', 'UAT'),
            'phonepe_merchant_id' => (string) SettingsStore::get('saas_gateways', 'phonepe_merchant_id', ''),
            'phonepe_salt_key' => SettingsStore::get('saas_gateways', 'phonepe_salt_key', '') ? '••••••••' : '',
            'phonepe_salt_index' => (string) SettingsStore::get('saas_gateways', 'phonepe_salt_index', '1'),

            'paytm_enabled' => (bool) SettingsStore::get('saas_gateways', 'paytm_enabled', false),
            'paytm_env' => (string) SettingsStore::get('saas_gateways', 'paytm_env', 'STAGING'),
            'paytm_merchant_id' => (string) SettingsStore::get('saas_gateways', 'paytm_merchant_id', ''),
            'paytm_merchant_key' => SettingsStore::get('saas_gateways', 'paytm_merchant_key', '') ? '••••••••' : '',
            'paytm_website' => (string) SettingsStore::get('saas_gateways', 'paytm_website', 'WEBSTAGING'),

            'amazon_pay_enabled' => (bool) SettingsStore::get('saas_gateways', 'amazon_pay_enabled', false),
            'amazon_pay_mode' => (string) SettingsStore::get('saas_gateways', 'amazon_pay_mode', 'sandbox'),
            'amazon_pay_merchant_id' => (string) SettingsStore::get('saas_gateways', 'amazon_pay_merchant_id', ''),
            'amazon_pay_access_key' => (string) SettingsStore::get('saas_gateways', 'amazon_pay_access_key', ''),
            'amazon_pay_secret_key' => SettingsStore::get('saas_gateways', 'amazon_pay_secret_key', '') ? '••••••••' : '',

            'cashfree_enabled' => (bool) SettingsStore::get('saas_gateways', 'cashfree_enabled', false),
            'cashfree_env' => (string) SettingsStore::get('saas_gateways', 'cashfree_env', 'TEST'),
            'cashfree_app_id' => (string) SettingsStore::get('saas_gateways', 'cashfree_app_id', ''),
            'cashfree_secret_key' => SettingsStore::get('saas_gateways', 'cashfree_secret_key', '') ? '••••••••' : '',

            'hdfc_enabled' => (bool) SettingsStore::get('saas_gateways', 'hdfc_enabled', false),
            'hdfc_env' => (string) SettingsStore::get('saas_gateways', 'hdfc_env', 'UAT'),
            'hdfc_merchant_id' => (string) SettingsStore::get('saas_gateways', 'hdfc_merchant_id', ''),
            'hdfc_api_key' => SettingsStore::get('saas_gateways', 'hdfc_api_key', '') ? '••••••••' : '',
            'hdfc_response_key' => SettingsStore::get('saas_gateways', 'hdfc_response_key', '') ? '••••••••' : '',

            'icici_enabled' => (bool) SettingsStore::get('saas_gateways', 'icici_enabled', false),
            'icici_env' => (string) SettingsStore::get('saas_gateways', 'icici_env', 'UAT'),
            'icici_merchant_id' => (string) SettingsStore::get('saas_gateways', 'icici_merchant_id', ''),
            'icici_sub_merchant_id' => (string) SettingsStore::get('saas_gateways', 'icici_sub_merchant_id', ''),
            'icici_aes_key' => SettingsStore::get('saas_gateways', 'icici_aes_key', '') ? '••••••••' : '',

            'bank_transfer_enabled' => (bool) SettingsStore::get('saas_gateways', 'bank_transfer_enabled', true),
            'bank_details' => (string) SettingsStore::get('saas_gateways', 'bank_details', ''),
        ];

        $transactions = $invoices->map(fn ($inv) => [
            'id' => $inv->id,
            'invoice_number' => $inv->invoice_number,
            'tenant_name' => $inv->tenant?->company_name ?? '—',
            'plan_name' => $inv->plan?->name ?? '—',
            'gateway' => $inv->gateway,
            'reference' => $inv->reference,
            'amount' => (float) $inv->amount,
            'currency' => $inv->currency ?: 'INR',
            'status' => $inv->status,
            'paid_at' => $inv->paid_at?->toDateString(),
            'created_at' => $inv->created_at?->toDateTimeString(),
        ])->values();

        $history = ActivityLog::where('action', 'like', 'saas.%')
            ->orderByDesc('id')
            ->limit(150)
            ->get(['id', 'action', 'description', 'user_name', 'created_at']);

        $modules = collect(ModuleRegistry::all())
            ->reject(fn ($m, $k) => $k === 'purchase')
            ->map(fn ($m, $k) => [
                'key' => $k,
                'label' => $m['label'],
                'enabled' => (bool) $m['enabled'],
                'locked' => $k === 'core',
            ])->values();

        return response()->json([
            'summary' => [
                'total_tenants' => $tenants->count(),
                'active_tenants' => $tenants->where('status', 'active')->count(),
                'trial_tenants' => $tenants->where('status', 'trial')->count(),
                'suspended_tenants' => $tenants->where('status', 'suspended')->count(),
                'total_plans' => $plans->count(),
                'total_revenue' => (float) $invoices->where('status', 'paid')->sum('amount'),
                'pending_revenue' => (float) $invoices->where('status', 'pending')->sum('amount'),
                'total_transactions' => $transactions->count(),
            ],
            'tenants' => $tenants,
            'plans' => $plans,
            'coupons' => $coupons,
            'invoices' => $invoices,
            'transactions' => $transactions,
            'history' => $history,
            'gateways' => $gateways,
            'modules' => $modules,
        ]);
    }

    // ── Companies / Workspaces ──
    public function storeTenant(Request $request)
    {
        $this->assertSuperAdmin($request);
        $data = $request->validate([
            'company_name' => 'required|string|max:160',
            'owner_name' => 'nullable|string|max:120',
            'owner_email' => 'nullable|email|max:160',
            'owner_password' => 'nullable|string|min:6|max:100',
            'phone' => 'nullable|string|max:40',
            'custom_domain' => 'nullable|string|max:180',
            'plan_id' => 'nullable|exists:saas_plans,id',
            'billing_cycle' => 'nullable|in:monthly,yearly',
            'status' => 'nullable|in:trial,active,suspended',
            'trial_ends_at' => 'nullable|date',
            'renewal_date' => 'nullable|date',
            'modules_override' => 'nullable|array',
            'notes' => 'nullable|string|max:1000',
            'logo' => 'nullable|image|mimes:png,jpg,jpeg,webp,svg|max:2048',
        ]);

        $ownerPassword = $data['owner_password'] ?? null;
        unset($data['owner_password']);
        if ($request->hasFile('logo')) {
            $data['logo_path'] = $request->file('logo')->store('company-logos', 'public');
        }
        unset($data['logo']);

        $slug = Str::slug($data['company_name']);
        $base = $slug ?: 'company';
        $i = 1;
        while (SaasTenant::where('slug', $slug)->exists()) {
            $slug = "{$base}-{$i}";
            $i++;
        }

        $tenant = SaasTenant::create([
            ...$data,
            'slug' => $slug,
            'billing_cycle' => $data['billing_cycle'] ?? 'monthly',
            'status' => $data['status'] ?? 'trial',
            'modules_override' => $data['modules_override'] ?? [],
        ]);

        if (! empty($data['owner_email']) && ! empty($ownerPassword)) {
            $companyAdminRole = Role::seedForTenant($tenant->id);
            $companyAdminRoleId = $companyAdminRole?->id;
            $existingUser = User::where('email', $data['owner_email'])->first();
            if ($existingUser) {
                $existingUser->update([
                    'tenant_id' => $tenant->id,
                    'name' => $data['owner_name'] ?: $existingUser->name,
                    'password' => Hash::make($ownerPassword),
                    'role_id' => $companyAdminRoleId ?? $existingUser->role_id,
                    'is_active' => ($data['status'] ?? 'trial') !== 'suspended',
                ]);
            } else {
                User::create([
                    'tenant_id' => $tenant->id,
                    'name' => $data['owner_name'] ?: $data['company_name'].' Admin',
                    'email' => $data['owner_email'],
                    'password' => Hash::make($ownerPassword),
                    'user_type' => 'employee',
                    'role_id' => $companyAdminRoleId,
                    'is_active' => ($data['status'] ?? 'trial') !== 'suspended',
                ]);
            }
        }

        ActivityLogger::log('saas.tenant_created', "Company '{$tenant->company_name}' created", $tenant);

        return response()->json($tenant->load('plan'), 201);
    }

    public function updateTenant(Request $request, SaasTenant $tenant)
    {
        $this->assertSuperAdmin($request);
        $data = $request->validate([
            'company_name' => 'required|string|max:160',
            'owner_name' => 'nullable|string|max:120',
            'owner_email' => 'nullable|email|max:160',
            'owner_password' => 'nullable|string|min:6|max:100',
            'phone' => 'nullable|string|max:40',
            'custom_domain' => 'nullable|string|max:180',
            'plan_id' => 'nullable|exists:saas_plans,id',
            'billing_cycle' => 'nullable|in:monthly,yearly',
            'status' => 'nullable|in:trial,active,suspended',
            'trial_ends_at' => 'nullable|date',
            'renewal_date' => 'nullable|date',
            'modules_override' => 'nullable|array',
            'notes' => 'nullable|string|max:1000',
            'logo' => 'nullable|image|mimes:png,jpg,jpeg,webp,svg|max:2048',
        ]);

        $ownerPassword = $data['owner_password'] ?? null;
        unset($data['owner_password']);
        if ($request->hasFile('logo')) {
            $data['logo_path'] = $request->file('logo')->store('company-logos', 'public');
        }
        unset($data['logo']);

        $tenant->update($data);

        if (! empty($data['owner_email'])) {
            $existingUser = User::where('email', $data['owner_email'])->first();
            $isActive = ($data['status'] ?? $tenant->status) !== 'suspended';
            if ($existingUser) {
                $updates = ['is_active' => $isActive, 'tenant_id' => $tenant->id];
                if (! empty($data['owner_name'])) {
                    $updates['name'] = $data['owner_name'];
                }
                if (! empty($ownerPassword)) {
                    $updates['password'] = Hash::make($ownerPassword);
                }
                $existingUser->update($updates);
            } elseif (! empty($ownerPassword)) {
                $companyAdminRole = Role::seedForTenant($tenant->id);
            $companyAdminRoleId = $companyAdminRole?->id;
                User::create([
                    'tenant_id' => $tenant->id,
                    'name' => $data['owner_name'] ?: $data['company_name'].' Admin',
                    'email' => $data['owner_email'],
                    'password' => Hash::make($ownerPassword),
                    'user_type' => 'employee',
                    'role_id' => $companyAdminRoleId,
                    'is_active' => $isActive,
                ]);
            }
        }

        ActivityLogger::log('saas.tenant_updated', "Company '{$tenant->company_name}' updated (status: {$tenant->status})", $tenant);

        return response()->json($tenant->fresh('plan'));
    }

    public function destroyTenant(Request $request, SaasTenant $tenant)
    {
        $this->assertSuperAdmin($request);
        $usersCount = User::where('tenant_id', $tenant->id)->count();
        $projectsCount = \App\Models\Project::withoutGlobalScopes()->where('tenant_id', $tenant->id)->count();
        $invoicesCount = SaasInvoice::where('tenant_id', $tenant->id)->count();
        if ($usersCount > 0 || $projectsCount > 0 || $invoicesCount > 0) {
            return response()->json([
                'message' => "Cannot delete \"{$tenant->company_name}\" — records exist ({$usersCount} users, {$projectsCount} projects, {$invoicesCount} invoices). Suspend / deactivate it instead to preserve history.",
            ], 422);
        }
        $name = $tenant->company_name;
        $tenant->delete();
        ActivityLogger::log('saas.tenant_deleted', "Company '{$name}' deleted");
        return response()->json(['message' => 'Company deleted']);
    }

    // ── Subscription Plans & Add-ons ──
    public function storePlan(Request $request)
    {
        $this->assertSuperAdmin($request);
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'description' => 'nullable|string|max:500',
            'monthly_price' => 'required|numeric|min:0',
            'yearly_price' => 'required|numeric|min:0',
            'trial_days' => 'nullable|integer|min:0|max:365',
            'max_users' => 'nullable|integer|min:1',
            'max_projects' => 'nullable|integer|min:1',
            'max_storage_mb' => 'nullable|integer|min:100',
            'modules' => 'nullable|array',
            'is_addon' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
        ]);

        $slug = Str::slug($data['name']);
        $base = $slug ?: 'plan';
        $i = 1;
        while (SaasPlan::where('slug', $slug)->exists()) {
            $slug = "{$base}-{$i}";
            $i++;
        }

        $plan = SaasPlan::create([...$data, 'slug' => $slug]);
        ActivityLogger::log('saas.plan_created', "SaaS plan '{$plan->name}' created", $plan);
        return response()->json($plan, 201);
    }

    public function updatePlan(Request $request, SaasPlan $plan)
    {
        $this->assertSuperAdmin($request);
        $data = $request->validate([
            'name' => 'required|string|max:120',
            'description' => 'nullable|string|max:500',
            'monthly_price' => 'required|numeric|min:0',
            'yearly_price' => 'required|numeric|min:0',
            'trial_days' => 'nullable|integer|min:0|max:365',
            'max_users' => 'nullable|integer|min:1',
            'max_projects' => 'nullable|integer|min:1',
            'max_storage_mb' => 'nullable|integer|min:100',
            'modules' => 'nullable|array',
            'is_addon' => 'nullable|boolean',
            'is_active' => 'nullable|boolean',
        ]);

        $plan->update($data);
        ActivityLogger::log('saas.plan_updated', "SaaS plan '{$plan->name}' updated", $plan);
        return response()->json($plan->fresh());
    }

    public function destroyPlan(Request $request, SaasPlan $plan)
    {
        $this->assertSuperAdmin($request);
        $tenantsCount = $plan->tenants()->count();
        $invoicesCount = SaasInvoice::where('plan_id', $plan->id)->count();
        if ($tenantsCount > 0 || $invoicesCount > 0) {
            return response()->json([
                'message' => "Cannot delete \"{$plan->name}\" — it is in use ({$tenantsCount} companies, {$invoicesCount} invoices). Deactivate the plan instead to maintain history.",
            ], 422);
        }
        $plan->delete();
        return response()->json(['message' => 'Plan deleted']);
    }

    // ── Coupons ──
    public function storeCoupon(Request $request)
    {
        $this->assertSuperAdmin($request);
        $data = $request->validate([
            'code' => 'required|string|max:60|unique:saas_coupons,code',
            'discount_type' => 'required|in:percent,flat',
            'discount_value' => 'required|numeric|min:0.01',
            'max_uses' => 'nullable|integer|min:1',
            'expires_at' => 'nullable|date',
            'is_active' => 'nullable|boolean',
        ]);
        $coupon = SaasCoupon::create([
            ...$data,
            'code' => strtoupper(trim($data['code'])),
        ]);
        return response()->json($coupon, 201);
    }

    public function destroyCoupon(Request $request, SaasCoupon $coupon)
    {
        $this->assertSuperAdmin($request);
        if ((int) $coupon->used_count > 0) {
            return response()->json([
                'message' => "Cannot delete coupon \"{$coupon->code}\" — it has been used {$coupon->used_count} time(s). Deactivate it instead to preserve history.",
            ], 422);
        }
        $coupon->delete();
        return response()->json(['message' => 'Coupon deleted']);
    }

    // ── Subscription Invoices ──
    public function storeInvoice(Request $request)
    {
        $this->assertSuperAdmin($request);
        $data = $request->validate([
            'tenant_id' => 'required|exists:saas_tenants,id',
            'plan_id' => 'nullable|exists:saas_plans,id',
            'amount' => 'required|numeric|min:0',
            'gateway' => 'required|in:stripe,razorpay,phonepe,paytm,amazon_pay,cashfree,hdfc,icici,bank_transfer',
            'reference' => 'nullable|string|max:120',
            'status' => 'required|in:pending,paid,failed',
            'paid_at' => 'nullable|date',
        ]);

        $invoiceNo = 'SAAS-'.now()->format('Ymd').'-'.strtoupper(Str::random(4));
        $invoice = SaasInvoice::create([
            ...$data,
            'invoice_number' => $invoiceNo,
            'currency' => 'INR',
            'paid_at' => $data['status'] === 'paid' ? ($data['paid_at'] ?? now()->toDateString()) : null,
        ]);

        $invoice->load(['tenant:id,company_name', 'plan:id,name']);
        ActivityLogger::log(
            'saas.invoice_created',
            "Invoice {$invoice->invoice_number} ({$invoice->status}) ₹{$invoice->amount} via {$invoice->gateway} for ".($invoice->tenant?->company_name ?? 'company'),
            $invoice
        );

        return response()->json($invoice, 201);
    }

    // ── Payment Gateways (Stripe, Razorpay, PhonePe, Paytm, Bank Transfer) ──
    public function updateGateways(Request $request)
    {
        $this->assertSuperAdmin($request);
        $data = $request->validate([
            'stripe_enabled' => 'nullable|boolean',
            'stripe_mode' => 'nullable|in:test,live',
            'stripe_key' => 'nullable|string|max:255',
            'stripe_secret' => 'nullable|string|max:255',
            'stripe_webhook_secret' => 'nullable|string|max:255',

            'razorpay_enabled' => 'nullable|boolean',
            'razorpay_mode' => 'nullable|in:test,live',
            'razorpay_key' => 'nullable|string|max:255',
            'razorpay_secret' => 'nullable|string|max:255',
            'razorpay_webhook_secret' => 'nullable|string|max:255',

            'phonepe_enabled' => 'nullable|boolean',
            'phonepe_env' => 'nullable|in:UAT,PROD',
            'phonepe_merchant_id' => 'nullable|string|max:255',
            'phonepe_salt_key' => 'nullable|string|max:255',
            'phonepe_salt_index' => 'nullable|string|max:20',

            'paytm_enabled' => 'nullable|boolean',
            'paytm_env' => 'nullable|in:STAGING,PROD',
            'paytm_merchant_id' => 'nullable|string|max:255',
            'paytm_merchant_key' => 'nullable|string|max:255',
            'paytm_website' => 'nullable|string|max:80',

            'amazon_pay_enabled' => 'nullable|boolean',
            'amazon_pay_mode' => 'nullable|in:sandbox,live',
            'amazon_pay_merchant_id' => 'nullable|string|max:255',
            'amazon_pay_access_key' => 'nullable|string|max:255',
            'amazon_pay_secret_key' => 'nullable|string|max:255',

            'cashfree_enabled' => 'nullable|boolean',
            'cashfree_env' => 'nullable|in:TEST,PROD',
            'cashfree_app_id' => 'nullable|string|max:255',
            'cashfree_secret_key' => 'nullable|string|max:255',

            'hdfc_enabled' => 'nullable|boolean',
            'hdfc_env' => 'nullable|in:UAT,PROD',
            'hdfc_merchant_id' => 'nullable|string|max:255',
            'hdfc_api_key' => 'nullable|string|max:255',
            'hdfc_response_key' => 'nullable|string|max:255',

            'icici_enabled' => 'nullable|boolean',
            'icici_env' => 'nullable|in:UAT,PROD',
            'icici_merchant_id' => 'nullable|string|max:255',
            'icici_sub_merchant_id' => 'nullable|string|max:255',
            'icici_aes_key' => 'nullable|string|max:255',

            'bank_transfer_enabled' => 'nullable|boolean',
            'bank_details' => 'nullable|string|max:2000',
        ]);

        SettingsStore::put('saas_gateways', 'stripe_enabled', (bool) ($data['stripe_enabled'] ?? false));
        SettingsStore::put('saas_gateways', 'stripe_mode', (string) ($data['stripe_mode'] ?? 'test'));
        SettingsStore::put('saas_gateways', 'stripe_key', (string) ($data['stripe_key'] ?? ''));
        if (! empty($data['stripe_secret']) && $data['stripe_secret'] !== '••••••••') {
            SettingsStore::put('saas_gateways', 'stripe_secret', (string) $data['stripe_secret']);
        }
        if (! empty($data['stripe_webhook_secret']) && $data['stripe_webhook_secret'] !== '••••••••') {
            SettingsStore::put('saas_gateways', 'stripe_webhook_secret', (string) $data['stripe_webhook_secret']);
        }

        SettingsStore::put('saas_gateways', 'razorpay_enabled', (bool) ($data['razorpay_enabled'] ?? false));
        SettingsStore::put('saas_gateways', 'razorpay_mode', (string) ($data['razorpay_mode'] ?? 'test'));
        SettingsStore::put('saas_gateways', 'razorpay_key', (string) ($data['razorpay_key'] ?? ''));
        if (! empty($data['razorpay_secret']) && $data['razorpay_secret'] !== '••••••••') {
            SettingsStore::put('saas_gateways', 'razorpay_secret', (string) $data['razorpay_secret']);
        }
        if (! empty($data['razorpay_webhook_secret']) && $data['razorpay_webhook_secret'] !== '••••••••') {
            SettingsStore::put('saas_gateways', 'razorpay_webhook_secret', (string) $data['razorpay_webhook_secret']);
        }

        SettingsStore::put('saas_gateways', 'phonepe_enabled', (bool) ($data['phonepe_enabled'] ?? false));
        SettingsStore::put('saas_gateways', 'phonepe_env', (string) ($data['phonepe_env'] ?? 'UAT'));
        SettingsStore::put('saas_gateways', 'phonepe_merchant_id', (string) ($data['phonepe_merchant_id'] ?? ''));
        SettingsStore::put('saas_gateways', 'phonepe_salt_index', (string) ($data['phonepe_salt_index'] ?? '1'));
        if (! empty($data['phonepe_salt_key']) && $data['phonepe_salt_key'] !== '••••••••') {
            SettingsStore::put('saas_gateways', 'phonepe_salt_key', (string) $data['phonepe_salt_key']);
        }

        SettingsStore::put('saas_gateways', 'paytm_enabled', (bool) ($data['paytm_enabled'] ?? false));
        SettingsStore::put('saas_gateways', 'paytm_env', (string) ($data['paytm_env'] ?? 'STAGING'));
        SettingsStore::put('saas_gateways', 'paytm_merchant_id', (string) ($data['paytm_merchant_id'] ?? ''));
        SettingsStore::put('saas_gateways', 'paytm_website', (string) ($data['paytm_website'] ?? 'WEBSTAGING'));
        if (! empty($data['paytm_merchant_key']) && $data['paytm_merchant_key'] !== '••••••••') {
            SettingsStore::put('saas_gateways', 'paytm_merchant_key', (string) $data['paytm_merchant_key']);
        }

        SettingsStore::put('saas_gateways', 'amazon_pay_enabled', (bool) ($data['amazon_pay_enabled'] ?? false));
        SettingsStore::put('saas_gateways', 'amazon_pay_mode', (string) ($data['amazon_pay_mode'] ?? 'sandbox'));
        SettingsStore::put('saas_gateways', 'amazon_pay_merchant_id', (string) ($data['amazon_pay_merchant_id'] ?? ''));
        SettingsStore::put('saas_gateways', 'amazon_pay_access_key', (string) ($data['amazon_pay_access_key'] ?? ''));
        if (! empty($data['amazon_pay_secret_key']) && $data['amazon_pay_secret_key'] !== '••••••••') {
            SettingsStore::put('saas_gateways', 'amazon_pay_secret_key', (string) $data['amazon_pay_secret_key']);
        }

        SettingsStore::put('saas_gateways', 'cashfree_enabled', (bool) ($data['cashfree_enabled'] ?? false));
        SettingsStore::put('saas_gateways', 'cashfree_env', (string) ($data['cashfree_env'] ?? 'TEST'));
        SettingsStore::put('saas_gateways', 'cashfree_app_id', (string) ($data['cashfree_app_id'] ?? ''));
        if (! empty($data['cashfree_secret_key']) && $data['cashfree_secret_key'] !== '••••••••') {
            SettingsStore::put('saas_gateways', 'cashfree_secret_key', (string) $data['cashfree_secret_key']);
        }

        SettingsStore::put('saas_gateways', 'hdfc_enabled', (bool) ($data['hdfc_enabled'] ?? false));
        SettingsStore::put('saas_gateways', 'hdfc_env', (string) ($data['hdfc_env'] ?? 'UAT'));
        SettingsStore::put('saas_gateways', 'hdfc_merchant_id', (string) ($data['hdfc_merchant_id'] ?? ''));
        if (! empty($data['hdfc_api_key']) && $data['hdfc_api_key'] !== '••••••••') {
            SettingsStore::put('saas_gateways', 'hdfc_api_key', (string) $data['hdfc_api_key']);
        }
        if (! empty($data['hdfc_response_key']) && $data['hdfc_response_key'] !== '••••••••') {
            SettingsStore::put('saas_gateways', 'hdfc_response_key', (string) $data['hdfc_response_key']);
        }

        SettingsStore::put('saas_gateways', 'icici_enabled', (bool) ($data['icici_enabled'] ?? false));
        SettingsStore::put('saas_gateways', 'icici_env', (string) ($data['icici_env'] ?? 'UAT'));
        SettingsStore::put('saas_gateways', 'icici_merchant_id', (string) ($data['icici_merchant_id'] ?? ''));
        SettingsStore::put('saas_gateways', 'icici_sub_merchant_id', (string) ($data['icici_sub_merchant_id'] ?? ''));
        if (! empty($data['icici_aes_key']) && $data['icici_aes_key'] !== '••••••••') {
            SettingsStore::put('saas_gateways', 'icici_aes_key', (string) $data['icici_aes_key']);
        }

        SettingsStore::put('saas_gateways', 'bank_transfer_enabled', (bool) ($data['bank_transfer_enabled'] ?? true));
        SettingsStore::put('saas_gateways', 'bank_details', (string) ($data['bank_details'] ?? ''));

        ActivityLogger::log('saas.gateways_updated', 'SaaS payment gateway settings updated (9 gateways)');

        return response()->json(['message' => 'Payment gateway settings saved.']);
    }

    /** GET /api/saas/tenants/{tenant}/data — Super Admin inspects all records belonging to one company. */
    public function tenantData(Request $request, SaasTenant $tenant)
    {
        $this->assertSuperAdmin($request);
        $tid = $tenant->id;

        $users = User::with(['role:id,name', 'department:id,name', 'designation:id,name'])
            ->where('tenant_id', $tid)
            ->orderBy('name')
            ->get(['id', 'name', 'username', 'email', 'phone', 'user_type', 'role_id', 'department_id', 'designation_id', 'is_active', 'created_at']);

        $projects = \App\Models\Project::withoutGlobalScopes()
            ->with('client:id,name')
            ->where('tenant_id', $tid)
            ->orderByDesc('id')
            ->get(['id', 'name', 'short_code', 'client_id', 'status', 'is_active', 'created_at']);
        $projectIds = $projects->pluck('id');

        $towersCount = \App\Models\Subproject::withoutGlobalScopes()->where('tenant_id', $tid)->count();

        $clients = \App\Models\Client::withoutGlobalScopes()
            ->where('tenant_id', $tid)
            ->orderBy('name')
            ->get(['id', 'name', 'email', 'phone', 'gstin']);

        $vendors = \App\Models\Vendor::withoutGlobalScopes()
            ->where('tenant_id', $tid)
            ->orderBy('name')
            ->get(['id', 'name', 'email', 'phone', 'gstin', 'category']);

        $billingCompaniesCount = \App\Models\BillingCompany::withoutGlobalScopes()->where('tenant_id', $tid)->count();

        $workOrders = class_exists(\App\Modules\Billing\Models\WorkOrder::class)
            ? \App\Modules\Billing\Models\WorkOrder::with(['vendor:id,name', 'project:id,name'])
                ->whereIn('project_id', $projectIds)
                ->latest('id')
                ->limit(100)
                ->get(['id', 'order_number', 'project_id', 'vendor_id', 'total_amount', 'payment_duration', 'expected_date', 'status'])
            : collect();
        $woIds = $workOrders->pluck('id');

        $purchaseOrders = class_exists(\App\Modules\Purchase\Models\PurchaseOrder::class)
            ? \App\Modules\Purchase\Models\PurchaseOrder::with(['vendor:id,name', 'project:id,name'])
                ->whereIn('project_id', $projectIds)
                ->latest('id')
                ->limit(100)
                ->get(['id', 'order_number', 'project_id', 'vendor_id', 'total_amount', 'status'])
            : collect();

        $bills = class_exists(\App\Modules\Billing\Models\AbstractBill::class)
            ? \App\Modules\Billing\Models\AbstractBill::with(['workOrder.vendor:id,name', 'taxBills:id,abstract_bill_id,bill_number,status', 'payments:id,abstract_bill_id,amount'])
                ->whereIn('work_order_id', $woIds)
                ->latest('id')
                ->limit(100)
                ->get()
                ->map(fn ($b) => [
                    'id' => $b->id,
                    'abstract_number' => $b->abstract_number,
                    'bill_number' => $b->taxBills->sortByDesc('id')->first()?->bill_number,
                    'vendor' => $b->workOrder?->vendor?->name ?? '—',
                    'gross_amount' => (float) $b->gross_amount,
                    'net_payable' => (float) $b->net_payable,
                    'paid_amount' => (float) $b->payments->sum('amount'),
                    'status' => $b->status,
                    'bill_date' => $b->bill_date?->toDateString(),
                ])
            : collect();

        $invoices = SaasInvoice::with('plan:id,name')
            ->where('tenant_id', $tid)
            ->latest('id')
            ->get();

        $budgets = class_exists(\App\Modules\Billing\Models\Budget::class)
            ? \App\Modules\Billing\Models\Budget::with(['project:id,name', 'subproject:id,name'])
                ->whereIn('project_id', $projectIds)
                ->latest('id')
                ->limit(100)
                ->get(['id', 'project_id', 'subproject_id', 'title', 'total_amount', 'status', 'created_at'])
            : collect();

        $payments = class_exists(\App\Modules\Billing\Models\Payment::class)
            ? \App\Modules\Billing\Models\Payment::with(['abstract.workOrder.vendor:id,name', 'abstract.taxBills:id,abstract_bill_id,bill_number'])
                ->whereIn('abstract_bill_id', $bills->pluck('id'))
                ->latest('payment_date')
                ->limit(100)
                ->get()
                ->map(fn ($p) => [
                    'id' => $p->id,
                    'bill_id' => $p->abstract_bill_id,
                    'bill_number' => $p->abstract?->taxBills?->sortByDesc('id')->first()?->bill_number ?? $p->abstract?->abstract_number ?? '—',
                    'vendor' => $p->abstract?->workOrder?->vendor?->name ?? '—',
                    'amount' => (float) $p->amount,
                    'mode' => $p->mode,
                    'payment_date' => $p->payment_date?->toDateString(),
                ])
            : collect();

        $inTat = 0;
        $overTat = 0;
        if (class_exists(\App\Modules\Billing\Models\AbstractApproval::class)) {
            $billIds = $bills->pluck('id');
            foreach (\App\Modules\Billing\Models\AbstractApproval::whereIn('abstract_bill_id', $billIds)->get(['status', 'due_at', 'acted_at']) as $ap) {
                $ok = ! $ap->due_at || ($ap->acted_at ? $ap->acted_at->lte($ap->due_at) : now()->lte($ap->due_at));
                if ($ok) $inTat++; else $overTat++;
            }
        }

        $wbsCodes = collect();
        if (class_exists(\App\Modules\Settings\Models\WbsCode::class)) {
            $subprojectIds = \App\Models\Subproject::withoutGlobalScopes()
                ->where('tenant_id', $tid)
                ->pluck('id');
            $headNames = \Illuminate\Support\Facades\Schema::hasTable('budget_heads')
                ? \Illuminate\Support\Facades\DB::table('budget_heads')->pluck('name', 'id')
                : collect();
            $wbsCodes = \App\Modules\Settings\Models\WbsCode::whereIn('subproject_id', $subprojectIds)
                ->orderBy('code')
                ->limit(200)
                ->get(['id', 'subproject_id', 'code', 'budget_head_id', 'description', 'tds_percent'])
                ->map(fn ($w) => [
                    'id' => $w->id,
                    'code' => $w->code,
                    'budget_head' => $headNames[$w->budget_head_id] ?? '—',
                    'description' => $w->description,
                    'tds_percent' => $w->tds_percent,
                    'is_active' => true,
                ]);
        }

        $bids = (class_exists(\App\Modules\Bidding\Models\Bid::class) && \Illuminate\Support\Facades\Schema::hasTable((new \App\Modules\Bidding\Models\Bid())->getTable()))
            ? \App\Modules\Bidding\Models\Bid::latest('id')->limit(100)->get()
            : collect();

        $planTasks = (class_exists(\App\Modules\Planning\Models\PlanTask::class) && \Illuminate\Support\Facades\Schema::hasTable((new \App\Modules\Planning\Models\PlanTask())->getTable()))
            ? \App\Modules\Planning\Models\PlanTask::latest('id')->limit(100)->get()
            : collect();

        $totalPaid = (float) $bills->sum('paid_amount');
        $totalApprovedNet = (float) $bills->where('status', 'approved')->sum('net_payable');
        $unpaidAmount = max(0, $totalApprovedNet - $totalPaid);

        return response()->json([
            'tenant' => $tenant->load('plan:id,name,monthly_price,yearly_price,modules'),
            'summary' => [
                'users' => $users->count(),
                'projects' => $projects->count(),
                'towers' => $towersCount,
                'clients' => $clients->count(),
                'vendors' => $vendors->count(),
                'billing_companies' => $billingCompaniesCount,
                'budgets' => $budgets->count(),
                'budget_value' => (float) $budgets->sum('total_amount'),
                'work_orders' => $workOrders->count(),
                'work_order_value' => (float) $workOrders->sum('total_amount'),
                'purchase_orders' => $purchaseOrders->count(),
                'purchase_order_value' => (float) $purchaseOrders->sum('total_amount'),
                'bills' => $bills->count(),
                'total_paid' => $totalPaid,
                'unpaid_amount' => $unpaidAmount,
                'in_tat' => $inTat,
                'over_tat' => $overTat,
                'wbs_count' => $wbsCodes->count(),
                'bids_count' => $bids->count(),
                'plan_tasks_count' => $planTasks->count(),
                'invoices' => $invoices->count(),
                'invoice_revenue' => (float) $invoices->where('status', 'paid')->sum('amount'),
            ],
            'users' => $users,
            'projects' => $projects,
            'budgets' => $budgets,
            'clients' => $clients,
            'vendors' => $vendors,
            'work_orders' => $workOrders,
            'purchase_orders' => $purchaseOrders,
            'bills' => $bills,
            'payments' => $payments,
            'wbs_codes' => $wbsCodes,
            'bids' => $bids,
            'plan_tasks' => $planTasks,
            'invoices' => $invoices,
        ]);
    }

    /** GET /api/saas/my-subscription — logged-in company's own plan details, usage, modules & invoices. */
    public function mySubscription(Request $request)
    {
        $user = $request->user();
        $tenantId = $user->tenant_id;

        if (! $tenantId) {
            // Super Admin fallback: show primary tenant or empty overview
            $tenant = SaasTenant::with('plan')->orderBy('id')->first();
        } else {
            $tenant = SaasTenant::with('plan')->find($tenantId);
        }

        if (! $tenant) {
            return response()->json([
                'tenant' => null,
                'plan' => null,
                'usage' => ['users' => 0, 'projects' => 0],
                'modules' => $user->effectiveModules(),
                'invoices' => [],
            ]);
        }

        $usersUsed = User::where('tenant_id', $tenant->id)->count();
        $projectsUsed = \App\Models\Project::withoutGlobalScopes()->where('tenant_id', $tenant->id)->count();
        $invoices = SaasInvoice::with('plan:id,name')
            ->where('tenant_id', $tenant->id)
            ->latest('id')
            ->get();

        return response()->json([
            'tenant' => [
                'id' => $tenant->id,
                'company_name' => $tenant->company_name,
                'owner_name' => $tenant->owner_name,
                'owner_email' => $tenant->owner_email,
                'custom_domain' => $tenant->custom_domain,
                'billing_cycle' => $tenant->billing_cycle,
                'status' => $tenant->status,
                'trial_ends_at' => $tenant->trial_ends_at?->toDateString(),
                'renewal_date' => $tenant->renewal_date?->toDateString(),
            ],
            'plan' => $tenant->plan,
            'usage' => [
                'users' => $usersUsed,
                'max_users' => (int) ($tenant->plan?->max_users ?? 0),
                'projects' => $projectsUsed,
                'max_projects' => (int) ($tenant->plan?->max_projects ?? 0),
                'max_storage_mb' => (int) ($tenant->plan?->max_storage_mb ?? 0),
            ],
            'modules' => $user->effectiveModules(),
            'invoices' => $invoices,
        ]);
    }
}
