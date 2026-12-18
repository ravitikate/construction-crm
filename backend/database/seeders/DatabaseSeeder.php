<?php

namespace Database\Seeders;

use App\Models\BillingCompany;
use App\Models\Client;
use App\Models\Permission;
use App\Models\Project;
use App\Models\Role;
use App\Models\Subproject;
use App\Models\User;
use App\Models\Vendor;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

class DatabaseSeeder extends Seeder
{
    public function run(): void
    {
        // ---------- Permissions catalogue ----------
        $catalogue = [
            'dashboard' => ['view' => 'View the dashboard and stats.'],
            'projects' => ['view' => 'View projects.', 'create' => 'Create projects.', 'edit' => 'Edit projects.', 'delete' => 'Delete projects.'],
            'subprojects' => ['view' => 'View subprojects / towers.', 'create' => 'Create subprojects.', 'edit' => 'Edit subprojects and assign members.', 'delete' => 'Delete subprojects.'],
            'members' => ['view' => 'View team members.', 'create' => 'Create team members and logins.', 'edit' => 'Edit team members.', 'delete' => 'Delete team members.'],
            'clients' => ['view' => 'View clients.', 'create' => 'Create clients.', 'edit' => 'Edit clients.', 'delete' => 'Delete clients.'],
            'billing_companies' => ['view' => 'View billing companies.', 'create' => 'Create billing companies.', 'edit' => 'Edit billing companies.', 'delete' => 'Delete billing companies.'],
            'vendors' => ['view' => 'View vendors.', 'create' => 'Create vendors.', 'edit' => 'Edit vendors.', 'delete' => 'Delete vendors.'],
            'approval_flows' => ['view' => 'View approval sequences.', 'manage' => 'Define approval sequences and time limits.'],
            'budgets' => ['view' => 'View budgets.', 'create' => 'Create budgets (manual / Excel).', 'edit' => 'Edit budgets.', 'validate' => 'Validate / un-validate budgets.', 'delete' => 'Delete budgets.'],
            'work_orders' => ['view' => 'View work orders.', 'create' => 'Create work orders.', 'edit' => 'Edit work orders.', 'validate' => 'Validate / un-validate work orders.', 'close' => 'Close approved work orders and release unused WBS commitment.', 'delete' => 'Delete work orders.'],
            'purchase_orders' => ['view' => 'View purchase orders.', 'create' => 'Create purchase orders.', 'edit' => 'Edit purchase orders.', 'validate' => 'Validate / cancel purchase orders.', 'close' => 'Close approved purchase orders and release unused WBS commitment.', 'delete' => 'Delete purchase orders.'],
            'bills' => ['view' => 'View abstracts / RA bills.', 'create' => 'Create abstracts and enter quantities.', 'submit' => 'Submit abstracts for approval.', 'approve' => 'Approve or reject abstracts.', 'debit' => 'Add debit notes on abstracts.', 'invoice' => 'Submit tax invoices.', 'delete' => 'Delete draft/rejected abstracts.'],
            'payments' => ['view' => 'View payments.', 'create' => 'Record payments against approved bills.'],
            'permissions' => ['manage' => 'Define roles and permissions for every user.'],
            'landing' => ['manage' => 'Manage every section, content block, pricing and SEO metadata of the public landing page.'],
            'masters' => ['manage' => 'Manage location, unit, GST and retention dropdown masters.'],
            'notifications' => ['view' => 'View notification log (email / SMS / WhatsApp).'],
            'activity_logs' => ['view' => 'View the global activity log.'],
        ];

        $permIds = [];
        foreach ($catalogue as $module => $actions) {
            foreach ($actions as $action => $desc) {
                $p = Permission::firstOrCreate(
                    ['module' => $module, 'action' => $action],
                    ['label' => ucwords(str_replace('_', ' ', $action)).' '.ucwords(str_replace('_', ' ', $module)), 'description' => $desc]
                );
                $permIds["{$module}.{$action}"] = $p->id;
            }
        }

        // ---------- Roles ----------
        $superAdmin = Role::firstOrCreate(['slug' => 'super-admin'], ['name' => 'Super Admin', 'description' => 'Full access to everything.', 'is_protected' => true]);
        $superAdmin->permissions()->sync(array_values($permIds));

        $projectManager = Role::firstOrCreate(['slug' => 'project-manager'], ['name' => 'Project Manager', 'description' => 'Manages projects, budgets and work orders.']);
        $pmPerms = collect($permIds)->filter(fn ($id, $key) => in_array(explode('.', $key)[0], ['dashboard', 'projects', 'subprojects', 'members', 'budgets', 'work_orders', 'purchase_orders', 'approval_flows', 'bills', 'notifications', 'activity_logs']) && ! in_array($key, ['permissions.manage', 'work_orders.close', 'work_orders.delete', 'projects.delete', 'purchase_orders.close', 'purchase_orders.delete', 'activity_logs.view']))
            ->values()->all();
        $projectManager->permissions()->sync($pmPerms);

        $approver = Role::firstOrCreate(['slug' => 'approver'], ['name' => 'Approver', 'description' => 'Approves abstracts and adds debit notes.']);
        $approver->permissions()->sync(collect($permIds)->filter(fn ($id, $key) => in_array($key, ['dashboard.view', 'bills.view', 'bills.approve', 'bills.debit', 'notifications.view', 'work_orders.view', 'purchase_orders.view', 'budgets.view']))->values()->all());

        $accounts = Role::firstOrCreate(['slug' => 'accounts'], ['name' => 'Accounts', 'description' => 'Records payments, views budgets and bills.']);
        $accounts->permissions()->sync(collect($permIds)->filter(fn ($id, $key) => in_array($key, ['dashboard.view', 'budgets.view', 'work_orders.view', 'purchase_orders.view', 'bills.view', 'payments.view', 'payments.create', 'notifications.view']))->values()->all());

        $seoRole = Role::firstOrCreate(['slug' => 'seo'], ['name' => 'SEO', 'description' => 'Owns the public landing page: sections, content, pricing and SEO metadata.']);
        $seoRole->permissions()->sync(collect($permIds)->filter(fn ($id, $key) => in_array($key, ['dashboard.view', 'landing.manage']))->values()->all());

        $vendorRole = Role::firstOrCreate(['slug' => 'vendor'], ['name' => 'Vendor', 'description' => 'Submits abstracts and invoices for own work orders.']);
        $vendorRole->permissions()->sync(collect($permIds)->filter(fn ($id, $key) => in_array($key, ['dashboard.view', 'work_orders.view', 'purchase_orders.view', 'bills.view', 'bills.create', 'bills.submit', 'bills.invoice', 'notifications.view']))->values()->all());

        // ---------- Users ----------
        $admin = User::create([
            'name' => 'Super Admin', 'username' => 'admin', 'email' => 'admin@buildbill.test', 'phone' => '9800000000',
            'password' => Hash::make('password'), 'role_id' => $superAdmin->id, 'user_type' => 'admin', 'is_active' => true,
        ]);
        User::create([
            'name' => 'Priya Sharma', 'username' => 'priya', 'email' => 'priya@buildbill.test', 'phone' => '9800000001',
            'password' => Hash::make('password'), 'role_id' => $projectManager->id, 'user_type' => 'employee', 'is_active' => true,
        ]);
        User::create([
            'name' => 'Rahul Verma', 'username' => 'rahul', 'email' => 'rahul@buildbill.test', 'phone' => '9800000002',
            'password' => Hash::make('password'), 'role_id' => $approver->id, 'user_type' => 'employee', 'is_active' => true,
        ]);
        User::create([
            'name' => 'Neha Kulkarni', 'username' => 'neha', 'email' => 'neha@buildbill.test', 'phone' => '9800000003',
            'password' => Hash::make('password'), 'role_id' => $accounts->id, 'user_type' => 'employee', 'is_active' => true,
        ]);
        User::create([
            'name' => 'SEO Manager', 'username' => 'seo', 'email' => 'seo@buildbill.test', 'phone' => '9800000009',
            'password' => Hash::make('password'), 'role_id' => $seoRole->id, 'user_type' => 'employee', 'is_active' => true,
        ]);

        // ---------- Clients / Billing companies / Vendors ----------
        $client = Client::create(['name' => 'Kohinoor Group', 'location_id' => $this->locId('Pimpri, Pune'), 'email' => 'client@kohinoor.test', 'phone' => '9811111111', 'gstin' => '27AAACK1234F1Z5', 'address' => 'Pimpri, Pune']);
        User::create([
            'name' => 'Kohinoor Client', 'username' => 'client', 'email' => 'client@kohinoor.test', 'phone' => '9811111111',
            'password' => Hash::make('password'), 'user_type' => 'client', 'client_id' => $client->id, 'is_active' => true,
        ]);

        $company = BillingCompany::create(['client_id' => $client->id, 'name' => 'Planedge Consultants Pvt. Ltd.', 'email' => 'billing@planedge.test', 'phone' => '9822222222', 'gstin' => '27AAECP9999Q1Z2']);
        User::create([
            'name' => 'Planedge Billing', 'username' => 'billing', 'email' => 'billing@planedge.test', 'phone' => '9822222222',
            'password' => Hash::make('password'), 'user_type' => 'billing_company', 'billing_company_id' => $company->id, 'client_id' => $client->id, 'is_active' => true,
        ]);

        $vendor = Vendor::create([
            'name' => 'Siddhi Group', 'contact_person' => 'Amit Patil', 'email' => 'vendor@siddhi.test', 'phone' => '9833333333',
            'gstin' => '27AAAPS5555S1Z9', 'pan' => 'AAAPS5555S', 'address' => 'Chinchwad, Pune', 'category' => 'contractor',
        ]);
        $vendorUser = User::create([
            'name' => 'Amit Patil (Siddhi Group)', 'username' => 'vendor', 'email' => 'vendor@siddhi.test', 'phone' => '9833333333',
            'password' => Hash::make('password'), 'role_id' => $vendorRole->id, 'user_type' => 'vendor', 'vendor_id' => $vendor->id, 'is_active' => true,
        ]);

        $vendor2 = Vendor::create([
            'name' => 'Sai Fabrication', 'contact_person' => 'Sunil Jadhav', 'email' => 'vendor@sai.test', 'phone' => '9844444444',
            'gstin' => '27AAAFS7777J1Z1', 'pan' => 'AAAFS7777J', 'address' => 'Bhosari, Pune', 'category' => 'contractor',
        ]);
        User::create([
            'name' => 'Sunil Jadhav (Sai Fab)', 'username' => 'sai', 'email' => 'vendor@sai.test', 'phone' => '9844444444',
            'password' => Hash::make('password'), 'role_id' => $vendorRole->id, 'user_type' => 'vendor', 'vendor_id' => $vendor2->id, 'is_active' => true,
        ]);

        // ---------- Project + subprojects (towers) ----------
        $project = Project::create([
            'name' => 'KWT Pimpri II', 'short_code' => 'PL1412', 'location' => 'Pimpri, Pune',
            'location_id' => $this->locId('Pimpri, Pune'),
            'client_id' => $client->id, 'description' => 'Residential towers at KWT Pimpri II', 'status' => 'active',
        ]);
        $tower1 = Subproject::create(['project_id' => $project->id, 'name' => 'Tower 1', 'code' => 'T1', 'location' => 'Pimpri']);
        $tower4 = Subproject::create(['project_id' => $project->id, 'name' => 'Tower 4', 'code' => 'T4', 'location' => 'Pimpri']);
        $tower5 = Subproject::create(['project_id' => $project->id, 'name' => 'Tower 5', 'code' => 'T5', 'location' => 'Pimpri']);
        $development = Subproject::create(['project_id' => $project->id, 'name' => 'Development', 'code' => 'DEV', 'location' => 'Pimpri']);
        $technical = Subproject::create(['project_id' => $project->id, 'name' => 'Technical Overheads', 'code' => 'TECH', 'location' => 'Pimpri']);

        $project2 = Project::create([
            'name' => 'Kohinoor World Tower, Mundhwa', 'short_code' => 'PL1378', 'location' => 'Mundhwa, Pune',
            'location_id' => $this->locId('Mundhwa, Pune'),
            'client_id' => $client->id, 'status' => 'active',
        ]);
        $kwtB = Subproject::create(['project_id' => $project2->id, 'name' => 'Tower B', 'code' => 'TB', 'location' => 'Mundhwa']);

        // Members assigned to towers
        $priya = User::where('username', 'priya')->first();
        $rahul = User::where('username', 'rahul')->first();
        $neha = User::where('username', 'neha')->first();
        $tower1->members()->sync([$priya->id, $rahul->id]);
        $tower4->members()->sync([$priya->id, $rahul->id, $neha->id]);
        $tower5->members()->sync([$priya->id, $rahul->id]);

        // ---------- Modules registry (default states from config/modules.php) ----------
        foreach (config('modules', []) as $key => $meta) {
            \Illuminate\Support\Facades\DB::table('modules')->updateOrInsert(
                ['key' => $key],
                [
                    'label' => $meta['label'] ?? ucfirst($key),
                    'description' => $meta['description'] ?? null,
                    'enabled' => (bool) ($meta['enabled'] ?? false),
                    'sort_order' => (int) ($meta['sort_order'] ?? 0),
                    'updated_at' => now(), 'created_at' => now(),
                ]
            );
        }
        \App\Support\ModuleRegistry::flush();

        // ---------- Module seeders (only when the module is enabled) ----------
        if (config('modules.settings.enabled', false) && class_exists(\App\Modules\Settings\Database\Seeders\SettingsSeeder::class)) {
            $this->call(\App\Modules\Settings\Database\Seeders\SettingsSeeder::class);
            $this->backfillLocationIds();
        }
        if (config('modules.billing.enabled', false) && class_exists(\App\Modules\Billing\Database\Seeders\BillingSeeder::class)) {
            $this->call(\App\Modules\Billing\Database\Seeders\BillingSeeder::class);
        }
    }

    /** Backfill location ids once the Settings module has seeded its lists. */
    private function backfillLocationIds(): void
    {
        Client::whereNull('location_id')->where('name', 'Kohinoor Group')->update(['location_id' => $this->locId('Pimpri, Pune')]);
        Project::whereNull('location_id')->where('short_code', 'PL1412')->update(['location_id' => $this->locId('Pimpri, Pune')]);
        Project::whereNull('location_id')->where('short_code', 'PL1378')->update(['location_id' => $this->locId('Mundhwa, Pune')]);
    }

    /** Resolve a settings location id without importing Settings classes. */
    private function locId(string $label): ?int
    {
        if (! \Illuminate\Support\Facades\Schema::hasTable('master_options')) {
            return null;
        }
        return \Illuminate\Support\Facades\DB::table('master_options')
            ->where('type', 'location')->where('label', $label)->value('id');
    }
}
