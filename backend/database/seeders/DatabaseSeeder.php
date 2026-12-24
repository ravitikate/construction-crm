<?php

namespace Database\Seeders;

use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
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
            'bills' => [
                'view' => 'View abstracts / RA bills.',
                'create' => 'Create abstracts and enter quantities.',
                'submit' => 'Submit abstracts for approval.',
                'approve_abstract' => 'Approve an abstract at its assigned approval level.',
                'reject_abstract' => 'Reject an abstract at its assigned approval level.',
                'observe' => 'View and post observations and messages on abstracts and Bills.',
                'debit' => 'Add debit notes on abstracts.',
                'invoice' => 'Submit tax invoices.',
                'delete' => 'Delete draft/rejected abstracts.',
            ],
            'tax_bills' => [
                'approve' => 'Approve a submitted tax Bill at its assigned approval level.',
                'reject' => 'Reject a submitted tax Bill at its assigned approval level.',
            ],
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
        $pmPerms = collect($permIds)->filter(fn ($id, $key) => in_array(explode('.', $key)[0], ['dashboard', 'projects', 'subprojects', 'members', 'budgets', 'work_orders', 'purchase_orders', 'approval_flows', 'bills', 'tax_bills', 'notifications', 'activity_logs']) && ! in_array($key, ['permissions.manage', 'work_orders.close', 'work_orders.delete', 'projects.delete', 'purchase_orders.close', 'purchase_orders.delete', 'activity_logs.view']))
            ->values()->all();
        $projectManager->permissions()->sync($pmPerms);

        $approver = Role::firstOrCreate(['slug' => 'approver'], ['name' => 'Approver', 'description' => 'Approves abstracts and tax Bills, raises observations and adds debit notes.']);
        $approver->permissions()->sync(collect($permIds)->filter(fn ($id, $key) => in_array($key, [
            'dashboard.view', 'bills.view', 'bills.approve_abstract', 'bills.reject_abstract', 'bills.observe', 'bills.debit',
            'tax_bills.approve', 'tax_bills.reject', 'notifications.view', 'work_orders.view', 'purchase_orders.view', 'budgets.view',
        ]))->values()->all());

        $accounts = Role::firstOrCreate(['slug' => 'accounts'], ['name' => 'Accounts', 'description' => 'Records payments, views budgets and bills.']);
        $accounts->permissions()->sync(collect($permIds)->filter(fn ($id, $key) => in_array($key, ['dashboard.view', 'budgets.view', 'work_orders.view', 'purchase_orders.view', 'bills.view', 'bills.observe', 'payments.view', 'payments.create', 'notifications.view']))->values()->all());

        $seoRole = Role::firstOrCreate(['slug' => 'seo'], ['name' => 'SEO', 'description' => 'Owns the public landing page: sections, content, pricing and SEO metadata.']);
        $seoRole->permissions()->sync(collect($permIds)->filter(fn ($id, $key) => in_array($key, ['dashboard.view', 'landing.manage']))->values()->all());

        $vendorRole = Role::firstOrCreate(['slug' => 'vendor'], ['name' => 'Vendor', 'description' => 'Submits abstracts and invoices and participates in bill observations for own work orders.']);
        $vendorRole->permissions()->sync(collect($permIds)->filter(fn ($id, $key) => in_array($key, ['dashboard.view', 'work_orders.view', 'purchase_orders.view', 'bills.view', 'bills.create', 'bills.submit', 'bills.observe', 'bills.invoice', 'notifications.view']))->values()->all());

        // ---------- Essential users only (Admin + Employees) ----------
        User::firstOrCreate(['username' => 'admin'], [
            'name' => 'Super Admin', 'email' => 'admin@buildbill.test', 'phone' => '9800000000',
            'password' => Hash::make('password'), 'role_id' => $superAdmin->id, 'user_type' => 'admin', 'is_active' => true,
        ]);
        User::firstOrCreate(['username' => 'priya'], [
            'name' => 'Priya Sharma', 'email' => 'priya@buildbill.test', 'phone' => '9800000001',
            'password' => Hash::make('password'), 'role_id' => $projectManager->id, 'user_type' => 'employee', 'is_active' => true,
        ]);
        User::firstOrCreate(['username' => 'rahul'], [
            'name' => 'Rahul Verma', 'email' => 'rahul@buildbill.test', 'phone' => '9800000002',
            'password' => Hash::make('password'), 'role_id' => $approver->id, 'user_type' => 'employee', 'is_active' => true,
        ]);
        User::firstOrCreate(['username' => 'neha'], [
            'name' => 'Neha Kulkarni', 'email' => 'neha@buildbill.test', 'phone' => '9800000003',
            'password' => Hash::make('password'), 'role_id' => $accounts->id, 'user_type' => 'employee', 'is_active' => true,
        ]);
        User::firstOrCreate(['username' => 'seo'], [
            'name' => 'SEO Manager', 'email' => 'seo@buildbill.test', 'phone' => '9800000009',
            'password' => Hash::make('password'), 'role_id' => $seoRole->id, 'user_type' => 'employee', 'is_active' => true,
        ]);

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

        // ---------- Settings masters only (Locations, Units, GST %, Retention %, Building Types, Construction Types, Budget Heads) ----------
        if (config('modules.settings.enabled', false) && class_exists(\App\Modules\Settings\Database\Seeders\SettingsSeeder::class)) {
            $this->call(\App\Modules\Settings\Database\Seeders\SettingsSeeder::class);
        }
    }
}
