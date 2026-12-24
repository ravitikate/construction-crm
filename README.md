
# Visioner One — Construction Project CRM

A **Laravel 13 (API) + Next.js 15 (web UI)** platform for construction operations:
Planning → Bidding → Drawings → Budget & Purchase → Site Quality / Flat Inspections → Bill Tracing & Approval → Payment.

Built to mirror the reference screens: *Create Bill (vendor enters quantities)*, *BOQ Excel*, *Budget heads*, *Work Order list*, *Permissions matrix*, *Bill Approval* and the *Top Sheet*.

![Dashboard](docs/screenshots/02-dashboard.png)

---

## 1. Feature checklist (mapped to your requirements)

| # | Requirement | Where |
|---|---|---|
| 1 | **Project** — name, short code, location (+ client) | `projects` table, *Projects & Towers* page |
| 2 | **Subproject (tower)** — name; assign members; **"assign same members to other towers"** checkbox | `subprojects`, `subproject_user`, Projects page → tower modal |
| 3 | **Member** — name, role, email, phone, username, password | `users`, *Members* page |
| 4 | **Client** — name, email, phone, username, password (login created) | `clients` + user, *Clients* page (Vendors are separate — *Vendors* page) |
| 5 | **Billing Company** — name, client, email, phone, username, password | `billing_companies` + user |
| 6 | **Bill approval sequence** — levels with **time limit in Hours or Days**; defined at **project level**, with **per-tower (subproject) provisioning** that overrides it | `approval_flows` / `approval_levels`, *Approval Sequence* page |
| 7 | **Budget** — project + subproject; **manual entry or Excel/CSV upload**; **Validate / Un-validate** | `budgets` / `budget_items`, *Budget* page, `POST /api/budgets/import` |
| 8 | **Work Order** — project, subproject, billing company, category (Contractor/Consultant), category type (Material / Labour / Material+Labour), reference no., vendor, order date, expected date, min billing limit, billing cycle, payment duration; **BOQ via Excel or manual**; **Validate/Un-validate** | `work_orders` / `work_order_items`, *Work Orders* page, `POST /api/work-orders/import-boq` |
| 9 | **Vendor creates abstract directly against the work order by entering quantities** — exactly like the *Create Bill* screenshot (Description, WBS, Quantity input, Unit Price, GST %, Basic, Total; remaining qty shown per line) | Work Order detail page → *Create Abstract / Bill* |
| 10 | **On submit → approval level 1 can Approve / Reject or send a message** | Bill page → approval banner + Chat tab |
| 11 | **Vendor can submit the tax invoice** after full approval | Bill page → *Submit Tax Invoice* |
| 12 | **After level 1 approved → level 2 → … etc.** (chain from the flow; final approval marks the bill Approved) | `BillingService::act()` |
| 13 | **Roles & Permissions** — admin-defined matrix per module/action (view/create/edit/delete/validate/approve/…) controlling what each user can see or do | *Roles & Permissions* page (`permissions`, `permission_role`), enforced by `permission:` middleware on API routes |
| 14 | **Vendor live bill tracking + notifications on Email / SMS / WhatsApp** | *Bills* page + Bill **Timeline**; `notification_logs`; `NotificationService` (mail via Laravel mailer; SMS/WhatsApp hooks ready for a provider) |
| 15 | **Approval-level employee can add a Debit note or chat on the vendor bill** | Bill page → *Debit Note* modal (steel / cement / electricity / other, reduces net payable) + **Chat** tab |
| 16 | **Automatic Top Sheet generated from the work order + bill data** (Previous | Current | Cumulative columns, gross certified, advance/retention/hold, debit details, net payable, amount in words) | Bill page → **Top Sheet** tab; `TopsheetService` |
| 17 | **Public, responsive construction CRM landing page** — Cinematic 3D hero (self-hosted `hero-building.jpg` — dusk render of the under-construction tower wrapped in holographic cyan wireframe floor plans + Gantt/planning sheet and golden BOQ budget panels, Cormorant Garamond headline, floating drawing/plan/budget hologram chips, slow Ken Burns + pointer parallax, FAA white double-flash crane strobe + pulsing/alternating red obstruction lights + amber roof aviation light, warm worklight flare + electric-blue welding-arc bursts, cyan hologram node pings, a sweeping LiDAR blueprint laser, ambient data-dust/ember particle canvas (JS-sized, pointer-events none), telemetry chips with live status LEDs, flickering warm site-window lights (lights layer JS-aligned to the cover-cropped image), and the last-created Drawings walkthrough loop screen-blended as a faint amber/cyan holographic projection over the tower (lidar/particles/video hidden under reduced motion) — in the spirit of modern Web3/DeFi 3D-animation shots), video clip, module grid, integrations + Approval Relay, testimonials and ₹ pricing with monthly/yearly toggle. **Every section can be hidden/shown, reordered (↑↓ arrows), deleted, restored or extended with custom text / banner sections — the order is fully admin-controlled — and typography (font family — Cormorant Garamond is the page default, self-hosted; base font size, line height, highlight-word style — globally or per-section overrides from the section organizer, incl. per-section line height, font style and text tone), color system and every word, plan, testimonial, footer link and SEO tag is editable. **“Watch the modules work” walkthrough rows** — three generated motion clips (Planning gantt milestone run, Bidding L1 comparison → work order, Drawings REV 04 approval) embedded in alternating video/copy rows | Public `/`; *Settings → Landing Page* (Super Admin + `seo` role); light/dark CRM logos at *Settings → Branding*; CRM dashboard typography in *Appearance* (includes Cormorant Garamond); content in `setting_values`; SEO: dynamic `<title>`/OG/Twitter/canonical, JSON-LD (Organization, WebSite, SoftwareApplication), `/robots.txt`, `/sitemap.xml` |
| + | **Modules manager** — admin turns feature modules (Billing, Settings, Bidding, Planning) on/off at runtime; an off module disappears from the menu and its pages/API go dead | *Settings → Modules* page; `GET/PUT /api/modules`; `App\Support\ModuleRegistry` |
| + | **Budget heads & WBS codes** — heads such as *Earth Work* get a WBS code per tower (`PL0001-Bldg-1`), broken down below it to any depth (`PL0001-Bldg-1.1`, `PL0001-Bldg-1.1.2.1` …); budget, work order and PO lines suggest the tower's codes | *Settings → Heads & WBS* (tabs *Budget Heads* and *WBS Codes*); `wbs_codes` |

---

## 2. Tech stack

- **Backend** — Laravel 13, Laravel Sanctum (token auth), maatwebsite/excel 1.x, SQLite (WAL mode) by default — switch to MySQL by editing `.env`.
- **Frontend** — Next.js 15 (App Router, JavaScript), plain CSS design system, `/api/*` proxied to Laravel.
- **Money** — Indian format (`₹ 1,04,363.28`), amounts in words in the Indian numbering system (Lakh / Crore).

```
buildbill/
├── backend/                 # Laravel 13 API — core in standard Laravel layout + self-contained modules
│   ├── app/
│   │   ├── Models/               CORE models: User, Role, Permission, Project, Subproject, Client, Vendor, BillingCompany
│   │   ├── Http/Controllers/     CORE controllers: Auth, Dashboard, Project, Subproject, Client, Vendor,
│   │   │                         BillingCompany, User, Role, Controller
│   │   ├── Http/Middleware/      EnsurePermission (permission:module.action)
│   │   └── Support/                  ModuleHooks (hook registry) · ModuleRegistry (DB-backed module on/off state)
│   │   ├── Models/Module.php     module state row (key, enabled, label, description, sort_order)
│   ├── routes/api.php           CORE routes only (auth, dashboard, projects/towers, clients, vendors, users, roles)
│   ├── app/Modules/             SELF-CONTAINED feature modules — routes + migrations + seeders inside each module
│   │   ├── Billing/              Models/ Services/ Imports/ Support/ Http/Controllers/
│   │   │   │                     routes/api.php · Database/Migrations/ · Database/Seeders/BillingSeeder.php
│   │   │   └─ Providers/BillingServiceProvider.php   loads routes + migrations, registers relations & dashboard hooks
│   │   ├── Settings/             Models/MasterOption · Http/Controllers/SettingController
│   │   │   │                     routes/api.php · Database/Migrations/ (master_options) · Database/Seeders/SettingsSeeder.php
│   │   │   └─ Providers/SettingsServiceProvider.php
│   │   ├── Bidding/              scaffold (bid model/controller, routes/api.php, migration) — disabled by default
│   │   └── Planning/             scaffold (plan task model/controller, routes/api.php, migration) — disabled by default
│   ├── config/modules.php       module defaults (label/description/sort/enabled) — DB `modules` table overrides at runtime
│   ├── bootstrap/providers.php  AppServiceProvider + one ServiceProvider per module
│   └── database/
│       ├── migrations/           core tables only (users, access control, clients/vendors/projects/towers, tokens)
│       └── seeders/DatabaseSeeder.php   core seed → calls module seeders (when enabled)
├── frontend/                # Next.js 15 — modules mirror the backend 1:1
│   ├── modules/
│   │   ├── core/                nav.js + pages/ (dashboard, projects, members, clients, vendors)
│   │   ├── billing/             nav.js + pages/ (budgets, work-orders, bills, approvals, notifications)
│   │   ├── settings/            nav.js + pages/ (masters, branding, landing-page editor, settings)
│   │   ├── bidding/ planning/   scaffold pages (shown only when enabled)
│   │   └── registry.js          module list + enabled flags from auth payload
│   ├── app/(app)/…              thin route files re-exporting module pages
│   ├── components/              AppShell (module sidebar), AddableSelect, Topsheet, Modal, Toast, Icons
│   └── lib/                     api, auth, format, options (shared dropdown store)
├── samples/                 # sample-budget.csv, sample-boq.csv
├── docs/screenshots/        # UI captures
├── start-api.sh             # Laravel API on :8010 (4 workers)
├── start-web.sh             # Next.js on :3000 (API proxy to :8010)
├── INSTALL.md               # step-by-step installation guide (start here)
├── RUN_LIVE.md              # run + verify + deploy guide
└── README.md
```

---

## 2b. Modules

**Core lives in the standard Laravel layout** (`app/Models`, `app/Http/Controllers`, `routes/api.php`). Everything else is a **self-contained module** under `backend/app/Modules/<Name>/` — and the frontend mirrors the same split under `frontend/modules/<name>/`.

| Module | Backend (`backend/app/Modules/…`) | Frontend (`frontend/modules/…`) | Owns |
|---|---|---|---|
| **core** (standard Laravel) | `app/Models`, `app/Http/Controllers`, `routes/api.php` | `core/` | Auth, users, roles & permissions, projects, towers, members, clients, vendors, billing companies, dashboard |
| **billing** | `Billing/` — models, services, imports, controllers, **`routes/api.php`**, **`Database/Migrations`**, **`Database/Seeders`**, provider, support | `billing/` | Budgets, work orders, abstracts (RA bills), approval chain, debit notes, invoices, payments, top sheet, notifications |
| **settings** | `Settings/` — `MasterOption`, `SettingController`, `WbsCode`, `WbsController`, **`routes/api.php`**, **`Database/Migrations`**, **`Database/Seeders`**, provider | `settings/` | Dropdown masters — locations, units, GST %, retention %, budget heads; WBS codes per tower |
| **bidding** | `Bidding/` — `Bid`, `BidController`, **`routes/api.php`**, migration, provider | `bidding/` | Tenders / bid comparison — disabled by default |
| **planning** | `Planning/` — `PlanTask`, `PlanTaskController`, **`routes/api.php`**, migration, provider | `planning/` | Project planning — disabled by default |

**How a module plugs in** (`app/Modules/Billing/Providers/BillingServiceProvider.php`):

```php
public function register(): void {
    if (!$this->enabled()) return;
    $this->loadMigrationsFrom(__DIR__.'/../Database/Migrations');   // module owns its tables
}
public function boot(): void {
    if (!$this->enabled()) return;
    $this->loadRoutesFrom(__DIR__.'/../routes/api.php');            // module owns its routes
    Project::resolveRelationUsing('approvalFlows', fn ($p) => $p->hasMany(ApprovalFlow::class)); // relations on core models
    ModuleHooks::register('dashboard.stats', …);                     // dashboard figures via hook
}
```

- **No core file imports any module class.** Core → module coupling is zero (checked by the smoke test). Modules reference *core* models freely (e.g. billing joins projects), and hook their data into core screens via `App\Support\ModuleHooks` (dashboard stats, pending approvals, recent bills, vendor work-order counts, project show relations).
- **Enabling / disabling at runtime — Settings → Modules (admin)**. The admin flips modules on/off with a switch; the state is stored in the `modules` table (`App\Support\ModuleRegistry` reads DB → config fallback) and applies **immediately, no deploy**:
  - **Off** ⇒ the sidebar hides that module's menu, its pages show a “<Module> module is switched off” notice (admins get a link back to Settings → Modules), every module route returns **404** (a `module:<key>` middleware on the module route group + the provider skips registering routes/migrations/hooks), `/api/me` returns `modules.<key> = false`, and the dashboard figures for it fall to zero.
  - **On** ⇒ routes come back, menus/pages reappear, numbers return.
  - `core` is **locked on** (`PUT /modules/core {enabled:false}` → 422); only admins (permission `permissions.manage`) can see/toggle the page (`GET /modules`, `PUT /modules/{key}`; everyone else → 403).
  - Config `backend/config/modules.php` still holds the *defaults* (and the label/description/sort order); a DB row overrides the enabled flag once toggled. The seeder seeds the table from the config defaults.
  - Modules whose code was deleted simply read as off (unknown key ⇒ disabled).
- **Removing a module for delivery** — delete `backend/app/Modules/<Name>/`, its line in `bootstrap/providers.php`, its entry in `config/modules.php`, then `frontend/modules/<name>/` + its thin routes in `frontend/app/(app)/`. Verified for **Billing** and **Settings**: with the folder physically deleted the app still boots and core + other modules work; migrations for the removed module simply don't run.
- **Seed data** — `DatabaseSeeder` seeds core; it calls `Settings\Database\Seeders\SettingsSeeder` and `Billing\Database\Seeders\BillingSeeder` only when those modules are enabled. Module seeders look core rows up by key (project `short_code`, usernames, names) instead of relying on the core seeder's variables.

**Round-2 UI modifications (all implemented):**

1. **Inline add-new in dropdowns** — `components/AddableSelect.js` (select + “＋” popover) for Location, Unit, GST %, Retention %.
2. **Location dropdown** on projects, towers and clients, fed from Settings.
3. **Settings sidebar group** — collapsible **Settings** parent with *Roles & Permissions* + *Locations, Units, GST & Retention*.
4. **Vendors separate from Clients** — `/clients` (with Billing Companies tab) and `/vendors` pages; old `/partners` redirects.
5. **Unit / GST % / Retention %** dropdowns on BOQ + budget lines; CRUD under Settings → Locations, Units, GST & Retention.
6. **Manual entry OR Excel upload on create AND edit** — segmented switch on both Budget and Work Order forms; Excel rows parse into the editable table (`POST /api/budgets/parse`, `POST /api/work-orders/import-boq`).
7. **Automatic calculations** — line qty × rate, GST, retention, live BOQ totals (Basic/GST/Retention), budget totals, vendor gross + min-billing-limit check.
8. **Responsive UI** — off-canvas sidebar drawer + hamburger < 1080px, wrapping form grids, scrollable tables, zero horizontal overflow at 390px.

---

## 3. Running it

> **New to the project? Follow [INSTALL.md](INSTALL.md)** — the copy-paste, step-by-step installation guide (prerequisites → backend → frontend → login → verify → troubleshooting).
> For deployment and the full acceptance walkthrough see [RUN_LIVE.md](RUN_LIVE.md).

### Prerequisites
PHP ≥ 8.3 (ext: pdo_sqlite / pdo_mysql, mbstring, xml, zip, gd), Composer 2, Node ≥ 18.18 (20 LTS recommended). Full details in [INSTALL.md §1](INSTALL.md#1-prerequisites).

### Backend

```bash
cd backend
composer install                       # add --ignore-platform-req=ext-gd if GD is absent (only needed for images)
cp .env.example .env && php artisan key:generate
touch database/database.sqlite
php artisan migrate:fresh --seed       # schema + permissions + demo data
php artisan serve --port=8010          # or: PHP_CLI_SERVER_WORKERS=4 php -S 0.0.0.0:8010 -t public
```

> MySQL instead of SQLite: set `DB_CONNECTION=mysql` (+ host/db/user/pass) in `.env`, then run the same migrate/seed commands.

### Frontend

```bash
cd frontend
npm install
API_URL=http://127.0.0.1:8010 npm run build
API_URL=http://127.0.0.1:8010 npm start      # http://localhost:3000  (production — recommended)
# or for hot-reload during development:  API_URL=http://127.0.0.1:8010 npm run dev
```

### Verify everything (one command)

```bash
python3 scripts/smoke-test.py                       # against http://127.0.0.1:8010
python3 scripts/smoke-test.py https://api.example.com   # against a live deployment
```

Runs 71 end-to-end checks (auth, permission enforcement, vendor → abstract → approval chain → debit → invoice → payment → Top Sheet → notifications) and exits non-zero on any failure.

---

## 4. Demo accounts (password: `password`)

| Username | Role | What you see |
|---|---|---|
| `admin` | Super Admin | Everything |
| `priya` | Project Manager | Budgets, work orders, approval sequences |
| `rahul` | Approver (Level 1) | Approval inbox, approve/reject, debit notes, chat |
| `neha` | Accounts | Payments |
| `seo` | SEO | Owns only the public landing page: sections, content, pricing and SEO tags (`landing.manage`) |
| `vendor` | Vendor — Siddhi Group | Own work orders; raise abstracts; tax invoices; notifications |
| `sai` | Vendor — Sai Fabrication | Own work orders (Tower 4) |
| `client` / `billing` | Client / Billing company | Portal logins |

---

## 5. The core flow (what to try)

1. **Admin → Approval Sequence** — a project-level chain exists (1: Rahul – 24 hours, 2: Admin – 2 days) and Tower 4 has its own 3-level chain (Rahul → Priya → Neha).
2. **Vendor (`vendor`)** → *Work Orders* → open `PL1412/WO/WRKC/26-27/Tower-1/M/1` → **Create Bill** screen: type quantities (BOQ remaining is enforced) → *Create Abstract / Bill*.
3. Bill page → **Submit for Approval** → chain is created from the applicable flow; level 1 is notified by email/SMS/WhatsApp.
4. **Approver (`rahul`)** → *Approval Inbox* or the Dashboard → open RA bill → **Approve / Reject** (with remarks), add a **Debit Note**, or **chat** on the bill.
5. After the last level approves → status **Approved** → vendor submits the **Tax Invoice**; accounts records a **Payment**.
6. **Top Sheet** tab on any bill → Previous / Current / Cumulative columns computed automatically from the work order + all approved earlier RA bills, ending with **NET PAYABLE AMOUNT** and the amount in words.
7. **Vendor** → *Bills* + *Notifications* shows real-time tracking of every activity and the notification log (email/SMS/WhatsApp).

### Excel / CSV uploads

- Budget: `POST /api/budgets/import` (multipart `file`, `project_id`, `subproject_id`, `title`).
  Header row: `WBS | Budget Head | Description | Unit | Quantity | Rates | Amount | Type` (order-insensitive, names fuzzy-matched).
- BOQ: `POST /api/work-orders/import-boq` (multipart `file`) → returns parsed items to preview in the New Work Order modal.
  Header row: `WBS | Description | Unit | Quantity | Rates | Retention % | GST %` — exactly the columns in your Excel screenshot (handles `-` / `18%` cells and skips section-heading rows).
- Ready-to-use files: `samples/sample-budget.csv`, `samples/sample-boq.csv`.

---

## 6. API overview (all under `/api`, Sanctum bearer token)

```
POST   /login                         → { token, user(role, permissions[]) }
GET    /me, /dashboard, /notifications
GET    /landing-page                   → public CMS content (bundled defaults on a fresh install)
GET    /landing-page/images/{slot}     → public uploaded hero / site-control image
GET    /branding                       → light / dark logo URLs and favicon URL
GET    /branding/logo/{variant}       → theme-specific logo; variant is `light` or `dark`
POST   /settings/branding/logo/{variant} → upload theme logo (`light` or `dark`; admin)
DELETE /settings/branding/logo/{variant} → reset to shared / built-in logo (admin)
PUT    /settings/landing-page          → save landing-page copy/modules (admin)
POST   /settings/landing-page/images/{slot}   → upload PNG/JPG/WebP (admin; max 8 MB)
DELETE /settings/landing-page/images/{slot}   → restore the bundled image (admin)

GET|POST|PUT|DELETE  /projects, /subprojects, /clients, /billing-companies, /vendors, /users
GET    /roles           POST|PUT|DELETE /roles[/{id}]        (permission:permissions.manage)
GET    /permissions     → modules with actions (for the matrix UI)
GET    /modules         → feature modules with enabled/locked state (admin)
PUT    /modules/{key}   { enabled: true|false }  → toggle a module on/off at runtime (admin)
GET    /approval-flows?project_id=&subproject_id=     POST /approval-flows

GET|POST|PUT  /budgets        POST /budgets/import        POST /budgets/parse   PATCH /budgets/{id}/status
GET|POST|PUT  /work-orders    POST /work-orders/import-boq   PATCH /work-orders/{id}/status

GET    /settings/options              → all masters grouped (location, unit, gst_rate, retention_rate)
GET    /settings/options/{type}       → one master list
POST   /settings/options              { type, label, value? }   ← inline "＋ add" from any dropdown
PUT|DELETE /settings/options/{id}

GET    /settings/wbs?subproject_id=   → the tower's WBS codes in tree order (id, parent_id, depth, code, head, description, used_in)
POST   /settings/wbs                  { subproject_id, code, budget_head_id | description }   ← head for a top-level code, description below one
PUT|DELETE /settings/wbs/{id}         a rename or delete includes every code below; refused (422) while in use
POST   /settings/wbs/add-used         { subproject_id } → lists the codes the tower's budgets and orders already use

GET    /bills                 (vendor: own only)
GET    /bills/pending         (approver inbox)
POST   /bills                 { work_order_id, items:[{work_order_item_id, qty}] }
PUT    /bills/{id}            (edit draft quantities)
POST   /bills/{id}/submit     → builds approval chain from the flow, notifies level 1
POST   /bills/{id}/act        { decision: approve|reject, remarks }
POST   /bills/{id}/debit-note { reason, steel, cement, electricity, other }
POST   /bills/{id}/messages   { body }
POST   /bills/{id}/invoice    { invoice_number, invoice_date }
POST   /bills/{id}/payments   { payment_date, amount, mode, utr }
GET    /bills/{id}/topsheet   → full Top Sheet JSON (header, work order, columns, debit, net, words)
DELETE /bills/{id}
```

### How permissions are enforced
- Every role has a set of `module.action` permissions (48 seeded actions across 14 modules).
- The UI hides menus/buttons without permission; the API additionally guards routes with `permission:module.action` middleware, so calls fail with **403** even if the UI is bypassed.
- `Super Admin` bypasses all checks; it is a **protected** role (cannot be edited or deleted).

### Billing rules implemented
- **Quantity validation** — a bill line can never exceed `BOQ qty − (approved + other pending bills)`, checked at save time with a clear message (`Quantities exceed the BOQ for PL0001-Bldg-1.2 — remaining 0.5 Cum.`).
- **Line math** — `amount = qty × rate`; `gst = amount × gst%`; `retention = amount × retention%`; `net payable = gross − advance recovery − retention − hold − debit`.
- **Approval chain** — subproject-specific flow wins over project-level; each level gets `due_at = now + time_limit (hours|days)`; only the current level's approver (or admin) can act; the next approver is notified at each step.
- **Top Sheet** — Previous = sum of earlier **approved** bills on the same work order; Current = this bill; Cumulative = Previous + Current. CGST/SGST = GST split evenly (intra-state).
- **Notifications** — every event (submitted, approved per level, rejected, message, invoice, payment) is written to `notification_logs` for **email**, **sms** and **whatsapp**. Email goes through Laravel's mailer (log driver in dev); SMS/WhatsApp dispatch `NotificationService::dispatch()` — plug your provider credentials into `config/services.php` to send for real.

---

## 7. Screens

| | |
|---|---|
| ![Login](docs/screenshots/01-login.png) | ![Work Orders](docs/screenshots/05-work-orders.png) |
| ![Budgets](docs/screenshots/04-budgets.png) | ![Create Bill](docs/screenshots/16-vendor-create-bill.png) |
| ![Top Sheet](docs/screenshots/14-topsheet.png) | ![Permissions](docs/screenshots/07-permissions.png) |
| ![Sidebar modules](docs/screenshots/19-sidebar-modules.png) | ![Settings masters](docs/screenshots/21-settings-masters.png) |
| ![WO manual/Excel](docs/screenshots/22-wo-manual-excel.png) | ![Mobile drawer](docs/screenshots/25-mobile-drawer.png) |
| ![Modules manager](docs/screenshots/27-modules-manager.png) | ![Module switched off](docs/screenshots/29-page-module-off.png) |

---

## 8. Notes / next steps

- The Laravel app is **API-only** (no Blade views) — Next.js is the single UI. `statefulApi()` is enabled for SPA cookies, but the UI ships with bearer tokens (simplest to run anywhere).
- Email is sent with `MAIL_MAILER=log` in `.env` (logged, not delivered). Configure SMTP in `.env` to deliver; wire Twilio/MSG91/Meta Cloud API in `NotificationService::dispatch()` for real SMS/WhatsApp.
- SQLite is configured with **WAL + busy timeout + IMMEDIATE transactions** so concurrent requests don't lock; for production use MySQL/PostgreSQL.
- Deletes cascade as expected (deleting a project removes its towers, budgets, work orders and bills).
- Sample data includes your BOQ exactly as in the Excel screenshot (15 lines, retention/GST per line) and the 23 budget heads with your amounts.

### Round 4 — workflow extensions

Round 4 adds editable, status-driven email templates and database-backed SMTP configuration; final-approval routing to Accounts; a full/partial manual payment record with gateway-ready fields; a pending-user/date-range delay report; admin-controlled debit entry stage; and individually assigned instance debits. Automatic two-day overdue reminders require the Laravel scheduler cron described in `INSTALL.md`. Payment gateway processing is intentionally not enabled yet; staff mark payments manually.
=======
# construction-crm
construction-crm 
