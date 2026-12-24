# BuildBill sidebar wireframe

```text
┌───────────────────────────┬───────────────────────────┐
│ [Building mark] BuildBill │ Page title    Appearance  │
├───────────────────────────┼───────────────────────────┤
│ CORE — always open        │                           │
│   Dashboard               │                           │
│   Projects & Towers       │     Active page content   │
│   Members                 │                           │
│   Clients / Vendors       │                           │
│   Roles & Permissions *   │                           │
│   Modules *               │                           │
│                           │                           │
│ [Bill]     Billing     ▾  │                           │
│   Budget                  │                           │
│   Work Orders             │                           │
│   Bills & Abstract        │                           │
│   …                       │                           │
│ [Cart]     Purchase    ▸  │                           │
│ [Gear]     Settings    ▸  │                           │
│ [Gavel]    Bidding     ▸  │                           │
│ [Calendar] Planning    ▸  │                           │
└───────────────────────────┴───────────────────────────┘
* Admin only; all other links remain subject to permissions.
```

Each enabled module with visible links has its own disclosure button. The active module opens by default unless the user has made an explicit choice. Choices persist in the current browser and do not enable, disable, or change access to any module. On narrow screens, the same sections appear in the mobile drawer.
