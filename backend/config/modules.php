<?php

/*
|--------------------------------------------------------------------------
| BuildBill modules — independent, removable feature modules
|--------------------------------------------------------------------------
| These are the DEFAULT states. The admin can flip modules on/off at runtime
| from Settings → Modules (stored in the `modules` table). The value here is
| used until a row exists for the module, and as the fallback if the DB is
| unavailable (e.g. during migrations).
|
| Each module owns its models, controllers, services, routes/api.php and
| database migrations inside app/Modules/<Name>. Disabling a module removes
| its routes (404), its sidebar menu and its pages in the UI.
*/

return [
    'core' => [
        'enabled' => true, 'label' => 'Core', 'sort_order' => 1,
        'description' => 'Projects, towers, members, clients, vendors, billing companies, users, roles & permissions. Always on.',
    ],

    'estimate' => [
        'enabled' => true, 'label' => 'Estimate', 'sort_order' => 2,
        'description' => 'Project and tower budgets / estimates and Excel budget import.',
    ],

    'order' => [
        'enabled' => true, 'label' => 'Order', 'sort_order' => 3,
        'description' => 'Work orders (BOQ), purchase orders (PO), Excel BOQ import, WBS validation, budget commitment, and date extension requests.',
    ],

    'billing' => [
        'enabled' => true, 'label' => 'Billing', 'sort_order' => 4,
        'description' => 'Vendor abstracts / RA bills, tax bills, multi-level approvals, debit notes, instance debits, delay report and top sheets.',
    ],

    'account' => [
        'enabled' => true, 'label' => 'Account', 'sort_order' => 5,
        'description' => 'Accounts queue, bill payment verification, full/partly payments and payment status tracking.',
    ],

    'settings' => [
        'enabled' => true, 'label' => 'Settings', 'sort_order' => 6,
        'description' => 'Dropdown masters, WBS codes, branding, display, custom dashboard, notifications, email templates and activity log.',
    ],

    'bidding' => [
        'enabled' => true, 'label' => 'Bidding', 'sort_order' => 7,
        'description' => 'Tenders and bid comparison against budgets. Scaffold — enable to expose /api/bids and the Bids & Tenders page.',
    ],

    'planning' => [
        'enabled' => false, 'label' => 'Planning', 'sort_order' => 8,
        'description' => 'Project planning / scheduling tasks per tower. Scaffold — enable to expose /api/plan-tasks and the Planning page.',
    ],
];
