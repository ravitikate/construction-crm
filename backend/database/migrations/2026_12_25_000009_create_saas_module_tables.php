<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('saas_plans')) {
            Schema::create('saas_plans', function (Blueprint $table) {
                $table->id();
                $table->string('name');
                $table->string('slug')->unique();
                $table->text('description')->nullable();
                $table->decimal('monthly_price', 12, 2)->default(0);
                $table->decimal('yearly_price', 12, 2)->default(0);
                $table->unsignedInteger('trial_days')->default(14);
                $table->unsignedInteger('max_users')->default(10);
                $table->unsignedInteger('max_projects')->default(5);
                $table->unsignedInteger('max_storage_mb')->default(1024);
                $table->json('modules')->nullable(); // ['core','estimate','order','billing','account','settings']
                $table->boolean('is_addon')->default(false);
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('saas_tenants')) {
            Schema::create('saas_tenants', function (Blueprint $table) {
                $table->id();
                $table->string('company_name');
                $table->string('slug')->unique();
                $table->string('owner_name')->nullable();
                $table->string('owner_email')->nullable();
                $table->string('phone')->nullable();
                $table->string('custom_domain')->nullable();
                $table->foreignId('plan_id')->nullable()->constrained('saas_plans')->nullOnDelete();
                $table->string('billing_cycle', 20)->default('monthly'); // monthly | yearly
                $table->string('status', 20)->default('active'); // trial | active | suspended
                $table->date('trial_ends_at')->nullable();
                $table->date('renewal_date')->nullable();
                $table->json('modules_override')->nullable(); // per-company overrides { billing: true, bidding: false }
                $table->text('notes')->nullable();
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('saas_coupons')) {
            Schema::create('saas_coupons', function (Blueprint $table) {
                $table->id();
                $table->string('code', 60)->unique();
                $table->string('discount_type', 20)->default('percent'); // percent | flat
                $table->decimal('discount_value', 10, 2)->default(0);
                $table->unsignedInteger('max_uses')->nullable();
                $table->unsignedInteger('used_count')->default(0);
                $table->date('expires_at')->nullable();
                $table->boolean('is_active')->default(true);
                $table->timestamps();
            });
        }

        if (! Schema::hasTable('saas_invoices')) {
            Schema::create('saas_invoices', function (Blueprint $table) {
                $table->id();
                $table->foreignId('tenant_id')->constrained('saas_tenants')->cascadeOnDelete();
                $table->foreignId('plan_id')->nullable()->constrained('saas_plans')->nullOnDelete();
                $table->string('invoice_number')->unique();
                $table->decimal('amount', 12, 2)->default(0);
                $table->string('currency', 10)->default('INR');
                $table->string('gateway', 30)->default('bank_transfer'); // stripe | razorpay | bank_transfer
                $table->string('reference')->nullable();
                $table->string('status', 20)->default('paid'); // pending | paid | failed
                $table->date('paid_at')->nullable();
                $table->timestamps();
            });
        }

        // Seed starter SaaS plans if empty
        if (DB::table('saas_plans')->count() === 0) {
            $now = now();
            DB::table('saas_plans')->insert([
                [
                    'name' => 'Starter',
                    'slug' => 'starter',
                    'description' => 'Essential construction CRM for small teams.',
                    'monthly_price' => 2999,
                    'yearly_price' => 29990,
                    'trial_days' => 14,
                    'max_users' => 10,
                    'max_projects' => 5,
                    'max_storage_mb' => 2048,
                    'modules' => json_encode(['core', 'estimate', 'order', 'billing', 'settings']),
                    'is_addon' => false,
                    'is_active' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
                [
                    'name' => 'Professional',
                    'slug' => 'professional',
                    'description' => 'Full billing, accounts, PO, and multi-level approval workflows.',
                    'monthly_price' => 7999,
                    'yearly_price' => 79990,
                    'trial_days' => 14,
                    'max_users' => 50,
                    'max_projects' => 25,
                    'max_storage_mb' => 10240,
                    'modules' => json_encode(['core', 'estimate', 'order', 'billing', 'account', 'settings']),
                    'is_addon' => false,
                    'is_active' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
                [
                    'name' => 'Enterprise',
                    'slug' => 'enterprise',
                    'description' => 'Unlimited scale with Bidding, Planning, custom domain & priority support.',
                    'monthly_price' => 14999,
                    'yearly_price' => 149990,
                    'trial_days' => 30,
                    'max_users' => 500,
                    'max_projects' => 200,
                    'max_storage_mb' => 51200,
                    'modules' => json_encode(['core', 'estimate', 'order', 'billing', 'account', 'settings', 'bidding', 'planning']),
                    'is_addon' => false,
                    'is_active' => true,
                    'created_at' => $now,
                    'updated_at' => $now,
                ],
            ]);
        }

        // Seed the primary workspace if empty
        if (DB::table('saas_tenants')->count() === 0) {
            $proPlanId = DB::table('saas_plans')->where('slug', 'enterprise')->value('id');
            DB::table('saas_tenants')->insert([
                'company_name' => 'Visioner One Consultants',
                'slug' => 'visioner-one',
                'owner_name' => 'Super Admin',
                'owner_email' => 'admin@visionerone.local',
                'custom_domain' => 'localhost',
                'plan_id' => $proPlanId,
                'billing_cycle' => 'yearly',
                'status' => 'active',
                'renewal_date' => now()->addYear()->toDateString(),
                'modules_override' => json_encode(new \stdClass()),
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }

        // Add Super Admin SaaS permissions
        $permissions = [
            ['module' => 'saas', 'action' => 'manage', 'label' => 'Manage SaaS Platform', 'description' => 'Full Super Admin access to SaaS Control Panel.'],
            ['module' => 'saas', 'action' => 'tenants', 'label' => 'Manage Companies / Workspaces', 'description' => 'Create, activate, suspend, and configure company modules & domains.'],
            ['module' => 'saas', 'action' => 'plans', 'label' => 'Manage Subscription Plans', 'description' => 'Create and edit plans, limits, and module gating.'],
            ['module' => 'saas', 'action' => 'billing', 'label' => 'Manage Gateways, Coupons & Invoices', 'description' => 'Configure Stripe/Razorpay/Bank Transfer gateways, coupons, and billing.'],
        ];

        $now = now();
        $ids = [];
        foreach ($permissions as $permission) {
            DB::table('permissions')->updateOrInsert(
                ['module' => $permission['module'], 'action' => $permission['action']],
                [...$permission, 'created_at' => $now, 'updated_at' => $now]
            );
            $ids[] = DB::table('permissions')
                ->where('module', $permission['module'])
                ->where('action', $permission['action'])
                ->value('id');
        }

        $superAdminRoleId = DB::table('roles')->where('slug', 'super-admin')->value('id');
        if ($superAdminRoleId) {
            foreach ($ids as $pid) {
                if ($pid) {
                    DB::table('permission_role')->insertOrIgnore([
                        'role_id' => $superAdminRoleId,
                        'permission_id' => $pid,
                    ]);
                }
            }
        }
    }

    public function down(): void
    {
        Schema::dropIfExists('saas_invoices');
        Schema::dropIfExists('saas_coupons');
        Schema::dropIfExists('saas_tenants');
        Schema::dropIfExists('saas_plans');

        $permissionIds = DB::table('permissions')->where('module', 'saas')->pluck('id');
        DB::table('permission_role')->whereIn('permission_id', $permissionIds)->delete();
        DB::table('permissions')->whereIn('id', $permissionIds)->delete();
    }
};
