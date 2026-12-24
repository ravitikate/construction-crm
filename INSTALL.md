# BuildBill — Step-by-Step Installation Guide

BuildBill has two parts:

| Part | Folder | Runs on | What it is |
|---|---|---|---|
| **API** | `backend/` | `http://localhost:8010` | Laravel 13 (PHP 8.3+), SQLite by default |
| **Web UI** | `frontend/` | `http://localhost:3000` | Next.js 15 (Node 20+), proxies `/api/*` → the API |

Follow the steps in order. Everything below is copy-paste; total time ~10 minutes on a fresh machine.

> **In a hurry?** There is a condensed one-screen version at the end — [§13 Quick reference](#13-quick-reference-one-screen).

---

## 1. Prerequisites

Install these once per machine.

### 1.1 PHP 8.3 or newer (tested on 8.4)

```bash
php -v        # must print PHP 8.3.x or 8.4.x
```

Required PHP extensions (almost all ship by default):

```
ctype  dom  fileinfo  filter  gd  iconv  libxml  mbstring  openssl
pcre  session  simplexml  tokenizer  xml  xmlreader  xmlwriter  zip  zlib
pdo_sqlite  sqlite3          # default database
# pdo_mysql                  # only if you will use MySQL (§8)
```

Check what you have:

```bash
php -m
```

If any are missing, install them:

| OS | Command |
|---|---|
| Ubuntu / Debian | `sudo apt update && sudo apt install -y php-cli php-mbstring php-xml php-zip php-gd php-sqlite3 php-curl php-intl` |
| macOS (Homebrew) | `brew install php` (bundles everything above) |
| Windows | install PHP 8.3+ from php.net and enable the extensions in `php.ini` |

> **`gd` missing but you don't want to install it?** Install dependencies with
> `composer install --ignore-platform-req=ext-gd`. The app works — CSV **and** XLSX
> BOQ/budget uploads were verified without gd; only image handling inside
> spreadsheet exports is affected (you don't use it in day-to-day flows).

### 1.2 Composer 2

```bash
composer --version    # 2.x
```

If missing: https://getcomposer.org/download/

```bash
# Ubuntu/Debian
sudo apt install -y composer
```

### 1.3 Node.js 20+ and npm

```bash
node -v    # v20.x or newer (Next 15 supports 18.18+ / 20+)
npm -v
```

If missing: https://nodejs.org (install the LTS release).

### 1.4 Python 3 (optional, only for the automated verification script)

```bash
python3 --version
```

---

## 2. Get the code

Unzip / clone the project so that you have this folder structure:

```
buildbill/
├── backend/
├── frontend/
├── samples/
├── scripts/
├── start-api.sh
├── start-web.sh
├── INSTALL.md
└── ...
```

Then open a terminal in the `buildbill/` folder — all commands below are relative to it.

```bash
cd path/to/buildbill
```

---

## 3. Install the backend (Laravel API)

### 3.1 Install PHP dependencies

```bash
cd backend
composer install
```

(First run downloads ~30 MB into `backend/vendor/`; takes 1–2 minutes.)

### 3.2 Create your environment file

```bash
cp .env.example .env
php artisan key:generate
```

`key:generate` writes a fresh `APP_KEY` into `.env` — required for login/session to work.

The default `.env.example` is already tuned for BuildBill: **SQLite** database,
**file** sessions/cache, **sync** queue, **log** mail. You do not need to edit anything for a local run.

### 3.3 Create the database and seed demo data

```bash
php artisan migrate --seed
```

> If Laravel asks *“The SQLite database … does not exist. Would you like to create it?”*,
> just press **Enter** (yes). In non-interactive shells (CI) add `--force`:
> `php artisan migrate --seed --force` — it creates the file automatically without prompting.

What this does:

- creates `backend/database/database.sqlite` automatically (SQLite needs no server),
- runs the core migrations + the module migrations (Billing, Settings, Bidding, Planning),
- seeds: roles & permissions, 8 demo users, 2 projects, 6 towers, 26 settings masters,
  2 budgets, 2 work orders with BOQ rows, 3 demo bills, and the module on/off defaults.

Expected tail of the output:

```
  App\Modules\Settings\Database\Seeders\SettingsSeeder ........... DONE
  App\Modules\Billing\Database\Seeders\BillingSeeder ............. DONE
```

> Re-run this any time you want a clean demo database:
> `php artisan migrate:fresh --seed`

### 3.4 Start the API

**Option A — helper script (recommended)**

```bash
cd ..                 # back to buildbill/
bash start-api.sh     # → http://localhost:8010  (4 PHP workers)
```

**Option B — plain Laravel**

```bash
cd backend
PHP_CLI_SERVER_WORKERS=4 php artisan serve --host=0.0.0.0 --port=8010
```

Quick check that the API is alive (in a second terminal):

```bash
curl -s -o /dev/null -w "%{http_code}\n" -X POST http://localhost:8010/api/login \
  -H "Content-Type: application/json" -d '{}'
# → 422  (validation error = the API is up and answering)
```

Leave this terminal running — the API must stay up while you use the UI.

---

## 4. Install the frontend (Next.js web app)

Open a **new terminal** in the `buildbill/` folder.

### 4.1 Tell the UI where the API lives

The UI proxy is baked in at **build time**, so set `API_URL` before building if the API is not on `http://127.0.0.1:8010`:

```bash
export API_URL=http://127.0.0.1:8010    # ← skip if your API is on the default port
```

(For a remote API, e.g. `export API_URL=https://api.mycompany.com`.)

### 4.1b Tell the public site where it lives (SEO metadata)

Open Graph, canonical URLs, `robots.txt` and `sitemap.xml` use the public origin. Set it before building (falls back to `http://localhost:3000`):

```bash
export NEXT_PUBLIC_SITE_URL=https://www.yourcompany.com
```

### 4.2 Install packages and build

```bash
cd frontend
npm install          # ~1 minute
npm run build        # production build — required, then UI starts fast and light
```

> Always use the production build for demos/servers. `npm run dev` works for
> coding but is slow and memory-hungry.

### 4.3 Start the UI

**Option A — helper script (recommended)**

```bash
cd ..                 # back to buildbill/
bash start-web.sh     # → http://localhost:3000
```

**Option B — plain Next**

```bash
cd frontend
API_URL=http://127.0.0.1:8010 npx next start -p 3000 -H 0.0.0.0
```

Open **http://localhost:3000** in your browser — you should see the login page.

---

## 5. Log in (demo accounts)

Password for **every** demo account is `password`.

| Username | Role | What they can do |
|---|---|---|
| `admin` | Super Admin | Everything — including **Settings → Modules** and **Roles & Permissions** |
| `priya` | Project Manager | Projects, budgets, work orders, approval flow |
| `rahul` | Approver (Level 1) | Approves bills, adds debit notes, chats |
| `neha` | Accounts | Views bills/budgets, records payments |
| `seo` | SEO | Edits only the public landing page (sections, content, pricing, SEO tags) — no CRM data |
| `vendor` | Vendor — Siddhi Group | Sees own work orders, creates abstracts/RA bills, submits invoices |
| `sai` | Vendor — Sai Fabrication | Same, second vendor |
| `client` | Client login | Client portal account |
| `billing` | Billing company login | Billing-company account |

The **`seo`** account exists on fresh installs only. On an existing database, log in as `admin`, open **Members → + New member**, create the person and pick the **SEO** role in the role dropdown (the `2026_12_17_000003_add_landing_manage_permission_and_seo_role` migration adds the role). The SEO role can open **Settings → Landing Page** only — it cannot see projects, bills or settings beyond it.

Tip: the login page shows quick-fill buttons for the first six accounts — click one to fill the form. (`client` and `billing` can be typed manually.)

---

## 6. Verify the installation (2 minutes)

### 6.1 Automated check

With both servers running:

```bash
python3 scripts/smoke-test.py                     # tests http://127.0.0.1:8010/api
# or against a non-default API:
python3 scripts/smoke-test.py http://localhost:8010
# or through the web proxy:
python3 scripts/smoke-test.py http://localhost:3000
```

Expected last lines:

```
═══ RESULT: 71 passed, 0 failed ═══
ALL CHECKS PASSED ✓
```

It exits non-zero on any failure, so it can be wired into CI.

> **Note:** the smoke test drives a real abstract bill through the approval chain,
> so afterwards the demo box has one extra bill. To return to the pristine demo data:
> `cd backend && php artisan migrate:fresh --seed`.
> (The script never toggles module settings permanently — Billing is restored to on at the end.)

### 6.2 Manual check

1. Log in at http://localhost:3000 as `admin` → the **Dashboard** shows projects: 2, work orders: 2, bills: 3.
2. **Projects & Towers** → click *KWT Pimpri II* → towers listed with member pills.
3. **Budget** → 2 seeded budgets; **Work Orders** → 2 seeded orders.
4. **Settings → Modules** (admin) → 5 modules with on/off switches (Core is locked on).
5. Log in as `vendor` → **Work Orders** → open `PL1412/WO/WRKC/26-27/Tower-1/M/1` → enter quantities → **Create Abstract / Bill**.

For the full 23-step acceptance walkthrough see [RUN_LIVE.md §B2](RUN_LIVE.md).

---

## 7. Stopping / restarting / resetting

| Task | Command |
|---|---|
| Stop a server | `Ctrl + C` in its terminal |
| Restart API | stop, then `bash start-api.sh` again |
| Restart UI | stop, then `bash start-web.sh` again |
| Reset demo data (clean slate) | `cd backend && php artisan migrate:fresh --seed` |
| Clear Laravel caches | `cd backend && php artisan optimize:clear` |
| Rebuild UI after frontend changes | `cd frontend && npm run build`, then restart the UI |

---

## 8. Optional: use MySQL instead of SQLite

1. Create an empty database and a user:

   ```sql
   CREATE DATABASE buildbill CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```

2. Make sure PHP has `pdo_mysql` (`php -m | grep pdo_mysql`; install `php-mysql` if not).

3. Edit `backend/.env`:

   ```ini
   DB_CONNECTION=mysql
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=buildbill
   DB_USERNAME=buildbill
   DB_PASSWORD=your-password
   ```

4. Migrate + seed:

   ```bash
   cd backend && php artisan migrate --seed
   ```

Keep `SESSION_DRIVER=file`, `CACHE_STORE=file`, `QUEUE_CONNECTION=sync` unless you have a reason to change them.

---

## 9. Optional: real email (and SMS / WhatsApp)

Out of the box mail is written to `backend/storage/logs/laravel.log` (`MAIL_MAILER=log`).
To send real email, set SMTP credentials in `backend/.env`:

```ini
MAIL_MAILER=smtp
MAIL_HOST=smtp.yourprovider.com
MAIL_PORT=587
MAIL_USERNAME=you@yourdomain.com
MAIL_PASSWORD=your-password
MAIL_ENCRYPTION=tls
MAIL_FROM_ADDRESS="billing@yourdomain.com"
```

SMS / WhatsApp messages are recorded in the `notification_logs` table by
`NotificationService::dispatch()` — plug your provider's API call in there to send for real.

---

## 10. Deploying to a server (VPS) — outline

The detailed nginx/php-fpm/pm2 + SSL configuration is in [RUN_LIVE.md §A3](RUN_LIVE.md). In short:

```bash
# on the server, inside buildbill/
cd backend  && composer install --no-dev --optimize-autoloader
cp .env.example .env && php artisan key:generate
# edit .env: APP_ENV=production, APP_DEBUG=false, APP_URL=https://your-domain
php artisan migrate --seed --force
cd ../frontend && npm ci && API_URL=https://your-domain bash -c 'npm run build'
```

- nginx serves `frontend` (`next start` behind a reverse proxy) and forwards `/api/*` to PHP-FPM (Laravel `public/`).
- Or the simplest single-host setup: keep `bash start-api.sh` and `bash start-web.sh` running under `systemd` / `pm2`, and put nginx in front with SSL.

---

## 11. What each folder is (quick map)

```
backend/                 Laravel API
  app/Models, app/Http    CORE (users, roles, projects, towers, clients, vendors)
  app/Modules/Billing     budgets, work orders, bills, approvals, top sheets  (routes + migrations inside)
  app/Modules/Settings    location/unit/GST/retention masters, budget heads, WBS codes
  app/Modules/Bidding     scaffold — off by default
  app/Modules/Planning    scaffold — off by default
  config/modules.php      module defaults (admin overrides in Settings → Modules)
  database/database.sqlite  your data (created by step 3.3)
frontend/                Next.js UI (mirrors the module split under modules/)
samples/                 sample-budget.csv, sample-boq.csv for the Excel uploads
scripts/smoke-test.py    71-check end-to-end verification
start-api.sh / start-web.sh   one-command servers
```

---

## 12. Troubleshooting

| Symptom | Fix |
|---|---|
| `could not find driver` on migrate | Enable `pdo_sqlite` (default) or `pdo_mysql`: `php -m`, install missing extension |
| Composer error `requires ext-gd` | Install `php-gd`, or run `composer install --ignore-platform-req=ext-gd` |
| `SQLSTATE HY000: database is locked` | Make sure `.env` has `SESSION_DRIVER=file`, `CACHE_STORE=file`, `QUEUE_CONNECTION=sync` (the shipped `.env.example` does) |
| Login page loads but API calls fail / 401 | API not running on `:8010`, or `API_URL` was wrong **at build time** → set `API_URL`, run `npm run build` again, restart UI |
| `php artisan` says “APP_KEY missing” | Run `php artisan key:generate` in `backend/` |
| Port 8010 or 3000 already in use | Find & stop the other process (`lsof -i :8010`), or change the port in `start-*.sh` (also update `API_URL`) |
| UI shows old data after upgrades | `php artisan optimize:clear`; for the UI: `npm run build` then restart |
| “Route not found” / 404 on `/api/budgets` etc. | The **Billing** module was switched off: log in as `admin` → **Settings → Modules** → switch it back on |
| Blank page / console errors after pulling new code | `cd frontend && rm -rf .next && npm run build`, restart UI |
| Seed looks different from this guide | `cd backend && php artisan migrate:fresh --seed` restores the pristine demo data |

---

## 13. Quick reference (one screen)

```bash
# 1) API — terminal 1
cd buildbill/backend
composer install
cp .env.example .env
php artisan key:generate
php artisan migrate --seed
cd .. && bash start-api.sh                 # http://localhost:8010

# 2) UI — terminal 2
cd buildbill/frontend
export API_URL=http://127.0.0.1:8010      # only if API is not on the default host/port
npm install
npm run build
cd .. && bash start-web.sh                 # http://localhost:3000

# 3) Open http://localhost:3000  →  login  admin / password

# 4) Verify — terminal 3
python3 scripts/smoke-test.py              # → 71 passed, 0 failed
```

## Round 4 — Email, Accounts Queue, and Reminders

- **Email configuration:** Admin → Settings → Notification Settings. Configure SMTP host, port, credentials, encryption and sender. The password is masked after save. Keep `MAIL_MAILER=log` for development; the SMTP panel stores runtime settings in the database.
- **Email templates:** Admin → Settings → Email Templates. Templates are automatically selected for abstract received, approval passed to the next approver, final approval (Accounts), rejection, tax invoice received, full/partial payment, observations, and overdue reminders. Template variables (for example `{{bill_number}}`, `{{approver}}`, `{{next_approver}}`, `{{net_payable}}`) are listed in the UI.
- **Two-day approval reminders:** Laravel's scheduler must run. Add this cron entry on the server (the command itself runs at 09:00 daily and avoids reminders more frequent than every two days):

  ```cron
  * * * * * cd /path/to/buildbill/backend && php artisan schedule:run >> /dev/null 2>&1
  ```

- **Accounts workflow:** Final approval moves the bill into `Accounts Queue`. Accounts staff can verify/amend debits and record full or partial payments. Payment gateway columns are reserved, but payments are currently manually marked; no gateway transaction is initiated.
- **Delay report:** Billing → Delay Bill Report filters approvals by pending user and submitted date range.
- **Instance debit:** Employees must be assigned the instance-debit privilege by an administrator under Members. An assigned employee can create a one-time debit for a specific vendor (optionally work-order scoped); it is applied to that employee's next matching bill action. The debit stage can be controlled in Notification Settings: abstract, after tax invoice, or both.

The automated checks include round-4 API contracts. Run `python3 scripts/smoke-test.py` from the project root after starting the API.

### Employee department and designation

In Core → Members, administrators can create department and designation options, assign them on the Add Employee/Edit Member form, and see both values in the member register. If an existing database is in use, run `php artisan migrate --force` after updating.

### Budget heads and WBS codes

Settings → Heads & WBS has two tabs. Create the heads under *Budget Heads*. Under *WBS Codes*, pick a tower, give each head its code (Earth Work → `PL0001-Bldg-1`) and add sub-codes below it with **+**, to any depth. The dots in a code decide where it sits. On an existing database run `php artisan migrate --force` after updating, then use **Add them** on the *WBS Codes* tab to list the codes a tower's budgets and orders already use.

### PHP / Composer compatibility

The backend dependency lock targets PHP 8.3.33 (compatible with PHP 8.3.x). Symfony components are locked to the Symfony 7.4 LTS line so Composer will not select Symfony 8.2, which requires PHP 8.4.1. Use Laragon's PHP 8.3 CLI when running Composer; verify with `php -v`, then run `composer install` from `backend` (do not run `composer update` on the deployed machine).
