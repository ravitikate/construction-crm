# BuildBill — How to run & verify (local + live)

Two parts: **A) run it**, **B) prove it's correct** (automated script + manual browser checklist).

---

## A. RUN IT

### A1. In this sandbox (already running)

| Service | URL | Start command |
|---|---|---|
| Web UI (Next.js, production build) | `http://localhost:3000` → preview pane | `bash start-web.sh` |
| API (Laravel, 4 workers) | `http://localhost:8010` | `bash start-api.sh` |

Log in with `admin` / `password` (or `vendor`, `rahul`, `priya`, `neha`, `sai`, `seo` — all password `password`).

If a process is stopped, restart it from the workspace:

```bash
bash /home/user/buildbill/start-api.sh     # port 8010
bash /home/user/buildbill/start-web.sh     # port 3000
```

> First time only (or after code changes): rebuild the UI → `cd frontend && npm run build`.
> (Production mode uses ~10x less RAM than `next dev` and answers in ~3 ms — use it for demos.)

### A2. From scratch on your own machine

Requirements: **PHP ≥ 8.3** (extensions: `pdo_sqlite` or `pdo_mysql`, `mbstring`, `xml`, `zip`, `bcmath`, `fileinfo`, `openssl`), **Composer**, **Node ≥ 18**.

```bash
# 1. Backend
cd buildbill/backend
composer install                                  # add --ignore-platform-req=ext-gd if GD missing
cp .env.example .env
php artisan key:generate
touch database/database.sqlite                    # (skip if using MySQL — see below)
php artisan migrate:fresh --seed                  # schema + roles/permissions + demo data
php artisan serve --port=8010

# 2. Frontend (new terminal)
cd buildbill/frontend
npm install
npm run build                                     # production bundle
API_URL=http://127.0.0.1:8010 npm start           # http://localhost:3000
```

**MySQL instead of SQLite** — edit `backend/.env`:

```ini
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=buildbill
DB_USERNAME=root
DB_PASSWORD=secret
```

then `php artisan migrate:fresh --seed` again. Nothing else changes (the WAL settings only apply to sqlite).

### A3. Deploying it live (VPS, e.g. Ubuntu + Nginx)

**Backend (Laravel) — api.yourdomain.com**

```bash
# nginx site
server {
    listen 80;
    server_name api.yourdomain.com;
    root /var/www/buildbill/backend/public;

    location / {
        try_files $uri $uri/ /index.php?$query_string;
    }
    location ~ \.php$ {
        include snippets/fastcgi-php.conf;
        fastcgi_pass unix:/run/php/php8.3-fpm.sock;
    }
}
```

```bash
# on the server
cd /var/www/buildbill/backend
composer install --no-dev --optimize-autoloader
cp .env.example .env && php artisan key:generate
# set DB_* to MySQL, APP_ENV=production, APP_DEBUG=false, APP_URL=https://api.yourdomain.com
php artisan migrate --force --seed
php artisan config:cache && php artisan route:cache
# (mail: set MAIL_MAILER=smtp + credentials to send real emails)
```

**Frontend (Next.js) — app.yourdomain.com**

```bash
cd /var/www/buildbill/frontend
npm ci
API_URL=https://api.yourdomain.com npm run build
pm2 start "npx next start -p 3000 -H 127.0.0.1" --name buildbill-web      # or a systemd unit
```

```nginx
server {
    listen 80;
    server_name app.yourdomain.com;
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Then add SSL: `certbot --nginx -d api.yourdomain.com -d app.yourdomain.com`.

> No nginx at all? Run `php artisan serve` + `next start` behind any reverse proxy/tunnel — API and UI talk over plain HTTP, nothing else is needed.

---

## B. VERIFY IT'S CORRECT

### B1. One-command automated check (use this on local OR live)

```bash
# local
python3 scripts/smoke-test.py

# live (pass your API base URL — with or without /api)
python3 scripts/smoke-test.py https://api.yourdomain.com
```

It runs **71 checks** over HTTP against whatever URL you pass:

| Group | What it proves |
|---|---|
| 1 Health & logins | 401 without token; all 8 demo accounts log in; wrong password rejected |
| 2 Permissions | vendor gets **403** creating a project / listing roles; admin reads the catalogue |
| 3 Master data | every list endpoint (projects, subprojects, budgets, work orders, bills, clients, vendors, users, notifications, dashboard) → 200; approval flow exists |
| 4 Vendor flow | sees own WO → creates draft abstract → **over-BOQ qty rejected (422)** → submit → chain built, status `in_approval` level 1 |
| 5 Approvals | rahul sees pending inbox → wrong-level approver blocked (422) → level 1 approve → level 2 approve → **approved** → debit note reduces net by exactly ₹1,500 |
| 6 Invoice/pay/topsheet | tax invoice 201, payment 201, **Top Sheet current-net == bill net**, previous-bill column populated from approved history, amount in words present, notifications logged on email+sms+whatsapp |
| 6b Modules & masters | auth payload `modules` flags; `/settings/options` lists; inline add + delete; GST label normalised; vendor blocked from master admin lists; `location_id` on clients/projects; **each module self-contained** (routes/api.php + Database/Migrations + ServiceProvider inside app/Modules/<Name>); **core in standard Laravel layout**; **no core PHP file imports module classes** |
| 6c Modules manager | `GET /modules` list + shape; core locked (PUT off → 422); vendor 403; toggle billing off → `/api/budgets` 404, `/api/projects` 200, `/me` flags flip, dashboard zeros; toggle on → 200 again; state persisted |
| 7 Guardrails | approved bill cannot be deleted (422) |

Expected output ends with `ALL CHECKS PASSED ✓` — and it exits non-zero on any failure, so you can wire it into CI/deploy hooks.

**Note:** the script creates one real abstract bill through the flow. After running it on a demo box and wanting pristine data: `cd backend && php artisan migrate:fresh --seed`.

### B2. Manual browser checklist (do these in order — 5 minutes)

Open the web URL → login `admin` / `password`.

| # | Where | Do | Expect |
|---|---|---|---|
| 1 | Dashboard | look at stat cards + "Pending your approval" | numbers > 0; 1 bill waiting at Level 2 (RA-3) |
| 2 | *Projects & Towers* | click a project → open a tower → **Edit / Members** | towers list w/ member pills; "assign same members to other towers" checkboxes in the add modal |
| 3 | *Members* | **+ Add Member** (name, role, username, password) → Save → logout, login as them | new user can log in and only sees what their role's permissions allow |
| 4 | *Approval Sequence* | pick project → see levels with **Hours/Days**; switch "Applies to" to a tower | tower-specific chain overrides the project-level one |
| 5 | *Budget* | **+ New Budget** → pick **Excel upload** in the Manual/Excel switch → `samples/sample-budget.csv` → rows load into the table (editable) → Create Budget | new budget row appears with the file's total; **Validate** flips to ✓ Validated. **Edit** on a budget shows the same Manual/Excel switch |
| 6 | *Work Orders* | **+ Add Order** → switch to **Excel upload** → `samples/sample-boq.csv` | modal fills 8 BOQ rows with Retention/GST parsed; auto totals strip (Basic / GST / Retention) updates; save → row in list → **Edit** re-opens the same form with Manual/Excel switch |
| 7 | Login `vendor` → *Work Orders* → open `…Tower-1/M/1` | type quantities on 2 lines (try more than remaining → input turns red) → **Create Abstract / Bill** | lands on new bill page as **Draft**, totals basic+GST−retention match the footer on the WO screen |
| 8 | Same bill page | **Submit for Approval** | status → **In Approval**, banner "Awaiting Level 1 — Rahul Verma", approvals tab shows the chain |
| 9 | Login `rahul` | *Approval Inbox* → open the bill → **✓ Approve** with remarks | moves to Level 2; timeline logs "Level 1 approved"; notifications page shows new email/sms/whatsapp rows |
| 10 | Login `admin` | open the bill → **✓ Approve** | bill becomes **Approved**; *Debit Note* / *Submit Tax Invoice* (vendor) / *Record Payment* buttons appear per role |
| 11 | Bill → **Top Sheet** tab | wait it builds | full sheet like the reference image: Previous / Current / Cumulative, gross certified, advance/retention/hold, debit details, **Net certified (A−B−C)**, net payable in words |
| 12 | Bill → **Chat** tab | send message as approver, login vendor and reply | both messages visible; each generates a notification row |
| 13 | Login `vendor` → *Bills* | look at list + open bill **Timeline** | only vendor's own bills; every step timestamped |
| 14 | Login `admin` → *Roles & Permissions* | pick a role, tick/untick, **Save changes** → login as that user | menu items and buttons appear/disappear; API returns **403** if the UI is bypassed |
| 15 | *Notifications* | filter by channel | rows for email / sms / whatsapp |
| 16 | *Projects & Towers* → **+ New Project** | open the **Location** dropdown → press **＋** → add a new location → it is auto-selected | new location saved to Settings → Locations; same dropdown offers it on towers and clients |
| 17 | *Settings → Locations, Units, GST & Retention* | add/edit/hide values in any of the 4 tabs | lists drive every dropdown in the app (Unit / GST % / Retention % on WO BOQ lines, budget lines) |
| 18 | *Work Orders* → any BOQ line | open **Unit**, **GST %**, **Retention %** dropdowns and press **＋** | new unit / % is created inline, selected, and appears in every other line + Settings |
| 19 | Sidebar | look at the module sections (**Billing**, **Settings**) | **Settings** is a collapsible parent holding *Roles & Permissions* and *Locations, Units, GST & Retention*; **Clients** and **Vendors** are separate menu entries |
| 20 | Resize the browser to phone width | hamburger icon appears → tap it | sidebar slides in as a drawer; tables scroll horizontally; no page-level horizontal overflow |
| 21 | *Settings → Modules* | toggle **Billing** off | switch turns grey; **Budget / Work Orders / Bills / Approvals Sequence / Notifications** vanish from the sidebar; open `/budgets` directly → “Billing module is switched off” notice; `/api/budgets` → 404; dashboard cards show 0 bills |
| 22 | *Settings → Modules* | toggle **Billing** back on | menu + pages return immediately, `/api/budgets` → 200, numbers come back |
| 23 | *Settings → Modules* | toggle **Bidding** on → open **Bids & Tenders**; then off again | page appears only while the module is on; Core shows “Always on” with no switch; login as `priya` → no Modules entry in the sidebar |

### B3. Known demo behaviours (not bugs)

- **Email** is logged not delivered (`MAIL_MAILER=log` → `backend/storage/logs/laravel.log`); set SMTP creds in `.env` to really send. **SMS/WhatsApp** rows are recorded in `notification_logs`; plug provider credentials into `NotificationService::dispatch()` to actually dispatch.
- The **same quantity cannot be billed twice** — remaining qty = BOQ − approved − pending; that's why old BOQ lines show "max …" in the input.
- `Super Admin` role is protected (cannot be edited/deleted) — by design.
- Deleting a project cascades to its towers, budgets, work orders and bills.
- On SQLite everything is one file (`backend/database/database.sqlite`) — back it up by copying the file (plus `-wal`/`-shm` while running).
