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

    'billing' => [
        'enabled' => true, 'label' => 'Billing', 'sort_order' => 2,
        'description' => 'Budgets, work orders (BOQ), vendor abstracts / RA bills, multi-level approvals, debit notes, invoices, payments, top sheets and notifications.',
    ],

    'purchase' => [
        'enabled' => true, 'label' => 'Purchase', 'sort_order' => 3,
        'description' => 'Purchase orders (PO) — material / service orders keyed to budget WBS codes, with their own page, approval-free status flow and Excel BOQ upload.',
    ],

    'settings' => [
        'enabled' => true, 'label' => 'Settings', 'sort_order' => 4,
        'description' => 'Dropdown masters (locations, units, GST %, retention %, billing/payment cycles, categories, debit heads, bill statuses, budget heads), WBS codes per tower and notification channel configuration.',
    ],

    'bidding' => [
        'enabled' => true, 'label' => 'Bidding', 'sort_order' => 5,
        'description' => 'Tenders and bid comparison against budgets. Scaffold — enable to expose /api/bids and the Bids & Tenders page.',
    ],

    'planning' => [
        'enabled' => false, 'label' => 'Planning', 'sort_order' => 6,
        'description' => 'Project planning / scheduling tasks per tower. Scaffold — enable to expose /api/plan-tasks and the Planning page.',
    ],
];
