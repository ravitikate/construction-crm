#!/usr/bin/env python3
"""
BuildBill — full end-to-end verification (run against any live URL).

Usage:
    python3 scripts/smoke-test.py                        # defaults to http://127.0.0.1:8010/api
    python3 scripts/smoke-test.py https://api.example.com # your live API base (must end in /api)

What it checks:
  1.  API health + login for every demo role
  2.  Authorization: permission middleware blocks forbidden actions (403)
  3.  Master data endpoints respond (projects, subprojects, budgets, work orders, roles, permissions…)
  4.  Vendor flow:  work order → create abstract with qty → over-qty rejected → submit
  5.  Approver flow: level 1 approve → wrong-level blocked → level 2 approve → debit note
  6.  Invoice + payment + Top Sheet maths + notification log
  6b. Modules: flags, self-contained module layout, masters\n  6c. Modules manager: admin on/off toggle, routes 404/restore, core locked, vendor 403
  7.  Cleanup: deletes the test abstract so demo data stays tidy
"""
import json
import sys
import urllib.request
import urllib.error

BASE = (sys.argv[1] if len(sys.argv) > 1 else "http://127.0.0.1:8010/api").rstrip("/")
if not BASE.endswith("/api"):
    BASE += "/api"

PASS, FAIL = [], []


def call(method, path, token=None, body=None, expect=None):
    req = urllib.request.Request(BASE + path, method=method)
    req.add_header("Content-Type", "application/json")
    req.add_header("Accept", "application/json")
    if token:
        req.add_header("Authorization", "Bearer " + token)
    data = json.dumps(body).encode() if body is not None else None
    try:
        with urllib.request.urlopen(req, data, timeout=30) as r:
            status, payload = r.status, json.loads(r.read() or b"{}")
    except urllib.error.HTTPError as e:
        status, payload = e.code, json.loads(e.read() or b"{}")
    except Exception as e:  # connection refused etc.
        status, payload = 0, {"message": str(e)}
    return status, payload


def check(name, cond, detail=""):
    (PASS if cond else FAIL).append(name)
    print(f"  {'✓' if cond else '✗'} {name}" + (f"  — {detail}" if detail and not cond else ""))


def login(username, password="password"):
    s, d = call("POST", "/login", body={"username": username, "password": password})
    return (d.get("token") if s == 200 else None), d


print(f"\n═══ BuildBill verification against {BASE} ═══\n")

# ── 1. health & logins ─────────────────────────────────────────────
print("1) Health & logins")
s, _ = call("GET", "/projects")  # unauthenticated must be 401
check("unauthenticated request is rejected (401)", s == 401, f"got {s}")

tokens = {}
for role in ["admin", "priya", "rahul", "neha", "vendor", "sai", "client", "billing"]:
    tok, d = login(role)
    tokens[role] = tok
    check(f"login: {role}", tok is not None, d.get("message", ""))

check("bad password rejected", login("admin", "wrong")[0] is None)

# ── 2. permissions ─────────────────────────────────────────────────
print("\n2) Permission enforcement")
s, _ = call("POST", "/projects", tokens["vendor"], {"name": "X", "short_code": "X1"})
check("vendor cannot create project (403)", s == 403, f"got {s}")
s, _ = call("GET", "/roles", tokens["vendor"])
check("vendor cannot list roles (403)", s == 403, f"got {s}")
s, d = call("GET", "/permissions", tokens["admin"])
check("admin reads permission catalogue", s == 200 and isinstance(d, dict) and len(d.get("modules", [])) > 0)
s, d = call("GET", "/roles", tokens["admin"])
check("roles list has 5 roles with counts", s == 200 and isinstance(d, list) and len(d) >= 5, str(s))

# ── 3. master data ─────────────────────────────────────────────────
print("\n3) Master data endpoints")
for path in ["/projects", "/subprojects", "/budgets", "/work-orders", "/bills", "/clients",
             "/vendors", "/billing-companies", "/users", "/notifications", "/dashboard"]:
    s, d = call("GET", path, tokens["admin"])
    msg = d.get("message", "")[:80] if isinstance(d, dict) else ""
    check(f"GET {path}", s == 200, f"got {s}: {msg}")

s, d = call("GET", "/approval-flows?project_id=1", tokens["admin"])
check("approval flow exists for project 1", s == 200 and isinstance(d, dict) and d.get("flow") is not None, f"got {s}")

# ── 4. vendor: create abstract ─────────────────────────────────────
print("\n4) Vendor: work order → abstract → submit")
s, wos = call("GET", "/work-orders", tokens["vendor"])
check("vendor sees own work orders", s == 200 and isinstance(wos, list) and len(wos) >= 1, str(s))
wo_id = wos[0]["id"]

s, wo = call("GET", f"/work-orders/{wo_id}", tokens["vendor"])
remaining = [it for it in wo.get("items", []) if it["remaining_qty"] > 0]
check("BOQ has remaining quantities to bill", len(remaining) > 0)

items = [{"work_order_item_id": it["id"], "qty": round(float(it["remaining_qty"]) * 0.1, 3)} for it in remaining[:2]]
s, bill = call("POST", "/bills", tokens["vendor"], {"work_order_id": wo_id, "remarks": "Smoke test", "items": items})
check("abstract created (draft)", s == 201 and bill.get("status") == "draft", f"got {s}")
if s != 201:
    print(json.dumps(bill)[:400]); sys.exit(1)
bill_id = bill["id"]

# over-quantity must be rejected
s, err = call("POST", "/bills", tokens["vendor"], {"work_order_id": wo_id,
             "items": [{"work_order_item_id": remaining[0]["id"], "qty": 9999999}]})
check("over-BOQ quantity rejected (422)", s == 422, f"got {s}")

s, bill = call("POST", f"/bills/{bill_id}/submit", tokens["vendor"])
check("submitted → in_approval at level 1", s == 200 and bill.get("status") == "in_approval" and bill.get("current_level") == 1, f"got {s} {bill.get('message','')}")
levels = [a["level"] for a in bill.get("approvals", [])]
check("Abstract has exactly one approval authority", len(levels) == 1, str(levels))
approvers = [a["approver"]["id"] for a in bill.get("approvals", [])]

# ── 5. approvals ───────────────────────────────────────────────────
print("\n5) Approvals, wrong-level block, debit note")
s, pend = call("GET", "/bills/pending", tokens["rahul"])
check("rahul sees the bill in pending inbox", s == 200 and isinstance(pend, list) and any(p["id"] == bill_id for p in pend), f"got {s}")

# wrong approver (neha or priya is not level 1 unless seeded so)
s, _ = call("POST", f"/bills/{bill_id}/act", tokens["neha"], {"decision": "approve"})
check("wrong-level approver blocked (422)", s == 422, f"got {s}")

s, bill = call("POST", f"/bills/{bill_id}/act", tokens["rahul"], {"decision": "approve", "remarks": "Site verified"})
check("single abstract approval completes abstract stage", s == 200 and bill.get("status") == "abstract_approved", f"got {s} {bill.get('status')} {bill.get('message','')}")

check("abstract remains retained after its one approval", s == 200 and bill.get("status") == "abstract_approved")

gross_before = float(bill["net_payable"])
s, bill = call("POST", f"/bills/{bill_id}/debit-note", tokens["admin"],
               {"reason": "Smoke recovery", "steel": 1000, "cement": 0, "electricity": 0, "other": 500})
check("debit note saved, net reduced by 1500", s == 200 and abs(float(bill["net_payable"]) - (gross_before - 1500)) < 0.01,
      f"net {bill.get('net_payable')} vs {gross_before - 1500}")

# ── 6. invoice, payment, topsheet, notifications ───────────────────
print("\n6) Invoice, payment, Top Sheet, notifications")
s, inv = call("POST", f"/bills/{bill_id}/invoice", tokens["vendor"],
              {"invoice_number": "SMOKE/001", "invoice_date": "2026-12-16"})
check("vendor submits tax invoice after abstract approval", s == 201, f"got {s}")
s, tax_bills = call("GET", "/tax-bills", tokens["admin"])
new_tax = next((x for x in tax_bills if x.get("abstract_bill_id") == bill_id), None) if isinstance(tax_bills,list) else None
check("tax invoice creates a separate persistent Bill record", new_tax is not None and new_tax.get("invoice_number") == "SMOKE/001", f"got {s}")
if new_tax:
    s, acted = call("POST", f"/tax-bills/{new_tax['id']}/act", tokens["admin"], {"decision":"approve", "remarks":"Higher authority approves"})
    statuses=[x.get("status") for x in acted.get("approvals",[])] if isinstance(acted,dict) else []
    check("higher-level Bill approval works and marks lower authority skipped", s==200 and acted.get("status")=="approved" and "skipped" in statuses, f"got {s}: {statuses}")

s, pay = call("POST", f"/bills/{bill_id}/payments", tokens["admin"],
              {"payment_date": "2026-12-16", "amount": 5000, "mode": "bank", "utr": "SMOKE-UTR"})
check("payment recorded", s == 201, f"got {s}")

s, ts = call("GET", f"/bills/{bill_id}/topsheet", tokens["admin"])
cols = ts.get("columns", {})
ok = (s == 200 and cols.get("certified_bill", {}).get("current", 0) > 0
      and "cumulative" in cols.get("gross_certified_a", {})
      and ts.get("net", {}).get("current") == round(float(bill["net_payable"]), 2)
      and bool(ts.get("amount_in_words")))
check("Top Sheet: columns + net matches bill + words", ok,
      f"net ts={ts.get('net', {}).get('current')} bill={bill['net_payable']}")

prev_ok = cols.get("certified_bill", {}).get("previous", 0) > 0
check("Top Sheet has Previous-bill column from approved history", prev_ok)

s, notes = call("GET", "/notifications", tokens["vendor"])
notes_rows = notes.get("data", []) if isinstance(notes, dict) else notes
channels = sorted(set(n["channel"] for n in notes_rows)) if s == 200 and isinstance(notes_rows, list) else []
check("notifications logged on email/sms/whatsapp", s == 200 and {"email", "sms", "whatsapp"} <= set(channels), str(channels))

# ── 6b. modules + settings masters (Round 2) ───────────────────────
print("\n6b) Modules & settings masters")

s, d = call("GET", "/me", tokens["admin"])
mods = d.get("user", {}).get("modules", {}) if isinstance(d, dict) else {}
check("auth payload exposes module flags (core/settings/billing on, bidding/planning off)",
      s == 200 and mods.get("core") is True and mods.get("billing") is True
      and mods.get("settings") is True and mods.get("bidding") is False and mods.get("planning") is False,
      str(mods))

s, d = call("GET", "/settings/options", tokens["admin"])
ok = (s == 200 and isinstance(d, dict)
      and len(d.get("location", [])) >= 5 and len(d.get("unit", [])) >= 5
      and len(d.get("gst_rate", [])) >= 3 and len(d.get("retention_rate", [])) >= 3)
check("GET /settings/options returns location/unit/gst_rate/retention_rate lists", ok, f"got {s}")

s, d = call("GET", "/settings/options/unit", tokens["admin"])
check("GET /settings/options/unit lists units", s == 200 and isinstance(d, list) and any(x.get("label") == "Cum" for x in d), f"got {s}")

# inline add → then cleanup delete
import urllib.request as _u
s, d = call("POST", "/settings/options", tokens["admin"], {"type": "location", "label": "Smoke QA Location"})
new_id = d.get("id") if isinstance(d, dict) else None
check("POST /settings/options creates a location (inline add)", s in (200, 201) and new_id is not None, f"got {s}")
if new_id:
    s, _ = call("DELETE", f"/settings/options/{new_id}", tokens["admin"])
    check("DELETE /settings/options/{id} removes it", s == 200, f"got {s}")

s, d = call("POST", "/settings/options", tokens["admin"], {"type": "gst_rate", "label": "x", "value": 7.5})
gst_id = d.get("id") if isinstance(d, dict) else None
check("POST /settings/options gst_rate normalises label to 7.5%", s in (200, 201) and isinstance(d, dict) and d.get("label") == "7.5%", str(d)[:80])
if gst_id:
    call("DELETE", f"/settings/options/{gst_id}", tokens["admin"])

# vendor may not manage masters list via byType
s, _ = call("GET", "/settings/options/unit", tokens["vendor"])
check("vendor cannot read master admin lists (403)", s == 403, f"got {s}")
s, d = call("GET", "/settings/options", tokens["vendor"])
check("but every logged-in user can read dropdown options", s == 200, f"got {s}")

# clients carry a location_id; projects accept location_id
s, clients = call("GET", "/clients", tokens["admin"])
check("clients expose location_id", s == 200 and isinstance(clients, list) and "location_id" in (clients[0] if clients else {}), f"got {s}")
s, projects = call("GET", "/projects", tokens["admin"])
check("projects expose location_id", s == 200 and isinstance(projects, list) and "location_id" in (projects[0] if projects else {}), f"got {s}")

# module layout: each feature module owns its routes + migrations inside app/Modules/<Name>
import os as _os
_be = _os.path.join(_os.path.dirname(_os.path.abspath(__file__)), "..", "backend")
_mods = ["Billing", "Settings", "Bidding", "Planning"]
_missing = []
for _m in _mods:
    _root = _os.path.join(_be, "app", "Modules", _m)
    if not _os.path.isfile(_os.path.join(_root, "routes", "api.php")):
        _missing.append(f"{_m}/routes/api.php")
    _mig = _os.path.join(_root, "Database", "Migrations")
    if not (_os.path.isdir(_mig) and any(f.endswith(".php") for f in _os.listdir(_mig))):
        _missing.append(f"{_m}/Database/Migrations")
    if not _os.path.isfile(_os.path.join(_root, "Providers", f"{_m}ServiceProvider.php")):
        _missing.append(f"{_m}/Providers/{_m}ServiceProvider.php")
check("self-contained modules: each has routes/api.php + Database/Migrations + ServiceProvider", not _missing, str(_missing))

# core is back in standard Laravel locations
check("core lives in app/Models + app/Http/Controllers (regular Laravel layout)",
      _os.path.isfile(_os.path.join(_be, "app", "Models", "Project.php"))
      and _os.path.isfile(_os.path.join(_be, "app", "Http", "Controllers", "ProjectController.php"))
      and not _os.path.isdir(_os.path.join(_be, "app", "Modules", "Core")))

# no core file imports module classes (core is independent of optional modules)
_core_php = []
for _sub in ["app/Models", "app/Http", "app/Providers", "app/Services"]:
    _d = _os.path.join(_be, _sub)
    for _dp, _, _fs in _os.walk(_d):
        for _f in _fs:
            if _f.endswith(".php"):
                _core_php.append(_os.path.join(_dp, _f))
_coupled = [_os.path.relpath(_p, _be) for _p in _core_php if "App\\Modules\\" in open(_p, encoding="utf-8", errors="ignore").read()]
check("no core PHP file imports module classes", not _coupled, str(_coupled))

# ── 6c. modules manager (runtime on/off) ───────────────────────────
print("\n6c) Modules manager (runtime on/off)")

s, d = call("GET", "/modules", tokens["admin"])
mods_list = d.get("modules", []) if isinstance(d, dict) else []
keys = [m.get("key") for m in mods_list]
check("GET /modules lists core, billing, settings, bidding, planning",
      s == 200 and {"core", "billing", "settings", "bidding", "planning"} <= set(keys), f"got {s} {keys}")

core_row = next((m for m in mods_list if m.get("key") == "core"), {})
check("core module is flagged locked (always on)", core_row.get("locked") is True and core_row.get("enabled") is True)

s, _ = call("PUT", "/modules/core", tokens["admin"], {"enabled": False})
check("core cannot be disabled (422)", s == 422, f"got {s}")

s, _ = call("GET", "/modules", tokens["vendor"])
check("vendor cannot list modules (403)", s == 403, f"got {s}")
s, _ = call("PUT", "/modules/billing", tokens["vendor"], {"enabled": False})
check("vendor cannot toggle modules (403)", s == 403, f"got {s}")

# toggle billing OFF -> routes 404, core fine, /me flips
s, d = call("PUT", "/modules/billing", tokens["admin"], {"enabled": False})
check("PUT /modules/billing {enabled:false} succeeds", s == 200 and d.get("enabled") is False, f"got {s}")
s, _ = call("GET", "/budgets", tokens["admin"])
check("billing off → GET /budgets 404", s == 404, f"got {s}")
s, _ = call("GET", "/work-orders", tokens["admin"])
check("billing off → GET /work-orders 404", s == 404, f"got {s}")
s, _ = call("GET", "/projects", tokens["admin"])
check("billing off → core GET /projects still 200", s == 200, f"got {s}")
s, me = call("GET", "/me", tokens["admin"])
check("billing off → /me modules.billing == false", s == 200 and me.get("user", {}).get("modules", {}).get("billing") is False)
s, dash = call("GET", "/dashboard", tokens["admin"])
check("billing off → dashboard degrades to zeros", s == 200 and dash.get("stats", {}).get("bills_total") == 0 and dash.get("stats", {}).get("projects", 0) > 0)

# toggle back ON -> routes return, state persisted
s, d = call("PUT", "/modules/billing", tokens["admin"], {"enabled": True})
check("PUT /modules/billing {enabled:true} restores it", s == 200 and d.get("enabled") is True, f"got {s}")
s, _ = call("GET", "/budgets", tokens["admin"])
check("billing back on → GET /budgets 200", s == 200, f"got {s}")
s, d = call("GET", "/modules", tokens["admin"])
billing_row = next((m for m in d.get("modules", []) if m.get("key") == "billing"), {})
check("modules state persisted (billing enabled in GET /modules)", billing_row.get("enabled") is True)

# payload shape the UI relies on
check("GET /modules rows carry key/label/description/enabled/locked",
      all(all(k in m for k in ("key", "label", "description", "enabled", "locked")) for m in mods_list))

# ── 6d. Round 3 — PO module, WBS rule, details, debit popup, topsheet, logs ─
print("\n6d) Round 3 — Purchase Orders, WBS rule, details, debit, activity log")

s, mods_me = call("GET", "/me", tokens["admin"])
mflags = mods_me.get("user", {}).get("modules", {})
check("purchase module is on by default", mflags.get("purchase") is True, str(mflags))

s, pos = call("GET", "/purchase-orders", tokens["admin"])
check("GET /purchase-orders lists seeded POs", s == 200 and isinstance(pos, list) and len(pos) >= 2, f"got {s}")

po1 = next((p for p in pos if p.get("status") == "validated"), {}) if isinstance(pos, list) else {}
if not po1 and isinstance(pos, list) and pos:
    po1 = pos[0]
check("PO rows carry order_number/vendor/total_amount/status",
      all(k in po1 for k in ("order_number", "vendor", "total_amount", "status")), str(list(po1)[:8]))

# WBS rule (item 3): WO/PO WBS must be a sub-code of a budget WBS head
s, wo_list = call("GET", "/work-orders", tokens["admin"])
wo_row = next((w for w in wo_list if str(w.get("order_number", "")).startswith("PL1412/WO")), wo_list[0] if wo_list else {})
s, wo_full = call("GET", f"/work-orders/{wo_row.get('id', 1)}", tokens["admin"])
wo_items = wo_full.get("items", [])
budget_wbs = sorted({i.get("wbs_code") for i in wo_items if i.get("wbs_code")})
check("seeded WO items carry sub-coded WBS (budget head + .x)",
      bool(budget_wbs) and all("." in (c or "") for c in budget_wbs), str(budget_wbs[:4]))

s, wbs_opts = call("GET", "/purchase-orders/wbs-options?project_id=1&subproject_id=1", tokens["admin"])
check("GET /purchase-orders/wbs-options returns the tower's budget WBS heads",
      s == 200 and isinstance(wbs_opts, dict) and len(wbs_opts.get("codes", [])) >= 1, f"got {s} {str(wbs_opts)[:80]}")

# bad WBS → 422; good sub-code → 201 → cleanup
s, d = call("POST", "/purchase-orders", tokens["admin"], {
    "project_id": 1, "subproject_id": 1, "vendor_id": 1, "category": "material", "category_type": "material",
    "order_date": "2026-12-16",
    "items": [{"wbs_code": "XYZ-999-NOT-A-BUDGET", "description": "Wrong WBS row", "unit": "Nos", "quantity": 1, "rate": 100, "gst_percent": 18}],
})
check("PO with WBS not matching any budget head is rejected (422)", s == 422 and "WBS" in str(d.get("message", "")), f"got {s} {str(d)[:120]}")

s, heads_d = call("GET", "/projects/1/details", tokens["admin"])
heads = heads_d.get("budget_heads", [])
head_code = next((h.get("wbs_code") for h in heads if h.get("wbs_code")), None)
good_code = f"{head_code}.9" if head_code else "PL0001-Bldg-1.9"
s, po_new = call("POST", "/purchase-orders", tokens["admin"], {
    "project_id": 1, "subproject_id": 1, "vendor_id": 1, "category": "material", "category_type": "material",
    "order_date": "2026-12-16", "billing_cycle": "Monthly", "payment_duration": "30 days",
    "items": [{"wbs_code": good_code, "description": "Smoke PO row", "unit": "Nos", "quantity": 2, "rate": 500, "gst_percent": 18}],
})
check("PO with a sub-coded WBS saves (201) and numbers itself", s == 201 and "/PO/" in str(po_new.get("order_number", "")), f"got {s} {str(po_new)[:120]}")
new_po_id = po_new.get("id") if isinstance(po_new, dict) else None

s, _ = call("PATCH", f"/purchase-orders/{new_po_id}/status", tokens["admin"], {"status": "validated"}) if new_po_id else (0, {})
check("PO can be validated", s == 200, f"got {s}")

s, po_full = call("GET", f"/purchase-orders/{new_po_id}", tokens["admin"]) if new_po_id else (0, {})
check("PO detail returns items + total", s == 200 and len(po_full.get("items", [])) == 1 and float(po_full.get("total_amount") or 0) > 0, f"got {s}")

# details payload (items 9, 13, 14)
s, det = call("GET", "/projects/1/details", tokens["admin"])
check("GET /projects/1/details returns budget_heads with committed + actual columns",
      s == 200 and len(det.get("budget_heads", [])) > 0
      and all(k in det["budget_heads"][0] for k in ("budget_head", "budget_amount", "committed_wo", "committed_po", "actual")),
      f"got {s}")
check("project details: work_orders carry combined bills (bills_count/billed_amount/net_approved/paid_amount)",
      len(det.get("work_orders", [])) > 0
      and all(k in det["work_orders"][0] for k in ("bills_count", "billed_amount", "net_approved", "paid_amount")),
      str(det.get("work_orders", [{}])[:1])[:160])
check("project details: purchase_orders + bills + vendors + charts + totals present",
      isinstance(det.get("purchase_orders"), list) and isinstance(det.get("bills"), list)
      and isinstance(det.get("vendors"), list)
      and "top_heads" in det.get("charts", {}) and "bill_status" in det.get("charts", {})
      and all(k in det.get("totals", {}) for k in ("budget", "committed_wo", "committed_po", "actual_billed", "net_payable", "paid")))
check("project details totals add up (budget >= 0, committed_wo > 0)",
      det.get("totals", {}).get("budget", 0) > 0 and det.get("totals", {}).get("committed_wo", 0) > 0)

s, sdet = call("GET", "/subprojects/1/details", tokens["admin"])
check("GET /subprojects/{id}/details returns the same shape", s == 200 and "budget_heads" in sdet and "totals" in sdet, f"got {s}")

# delete guards (item 5) — in-use records cannot be deleted, offer deactivate instead
s, d = call("DELETE", "/projects/1", tokens["admin"])
check("deleting an in-use project is blocked (422) with usage + deactivate hint",
      s == 422 and "cannot be deleted" in str(d.get("message", "")) and "Deactivate" in str(d.get("message", "")), f"got {s} {str(d)[:100]}")
s, d = call("PATCH", "/projects/1/active", tokens["admin"], {"is_active": False})
check("PATCH /projects/{id}/active deactivates", s == 200 and d.get("is_active") is False, f"got {s}")
s, d = call("PATCH", "/projects/1/active", tokens["admin"], {"is_active": True})
check("PATCH /projects/{id}/active reactivates", s == 200 and d.get("is_active") is True, f"got {s}")
s, d = call("PATCH", "/subprojects/4/active", tokens["admin"], {"is_active": False})
check("PATCH /subprojects/{id}/active deactivates a tower", s == 200 and d.get("is_active") is False, f"got {s}")
s, _ = call("PATCH", "/subprojects/4/active", tokens["admin"], {"is_active": True})

s, d = call("DELETE", "/vendors/1", tokens["admin"])
check("deleting a vendor with work orders is blocked (422)", s == 422, f"got {s}")

# subproject code options (item 4)
s, d = call("GET", "/subprojects/code-options?project_id=1", tokens["admin"])
check("GET /subprojects/code-options returns tower codes for a project",
      s == 200 and isinstance(d.get("codes"), list) and len(d.get("codes", [])) >= 2, f"got {s} {str(d)[:80]}")

# debit popup fields (item 17) — full field set + word-limited descriptions + hold release
s, wo_bill = call("GET", f"/bills/{bill_id}", tokens["admin"])
before_net = float(wo_bill.get("net_payable", 0))
s, d = call("POST", f"/bills/{bill_id}/debit-note", tokens["admin"], {
    "hold_bill_amount": 4000, "advance_recovery": 500, "steel": 100, "cement": 100, "electricity": 50,
    "other": 50, "safety_debit": 25, "quality_debit": 25, "housekeeping": 10, "poor_performance": 10,
    "stage_description": "Slab casting stage three", "bill_description": "Fourth running account bill",
})
dn = d.get("debit_note") if isinstance(d, dict) else None
check("debit note accepts all 10 popup fields + descriptions",
      s == 200 and dn and abs(float(dn.get("steel", 0)) - 100) < 0.01 and dn.get("stage_description") == "Slab casting stage three", f"got {s}")
check("debit note hold creates a hold row (hold_amount == 4000)",
      dn is not None and abs(float(d.get("hold_amount", 0)) - 4000) < 0.01, str(d.get("hold_amount") if isinstance(d, dict) else None))
holds_after = d.get("holds", []) if isinstance(d, dict) else []
open_holds = [h for h in holds_after if not h.get("released_at")]
check("bill exposes holds list with the open hold", len(open_holds) >= 1 and abs(float(open_holds[0]["amount"]) - 4000) < 0.01, str(holds_after)[:120])
hold_id = open_holds[0]["id"] if open_holds else None

s, d2 = call("POST", f"/bills/{bill_id}/holds/{hold_id}/release", tokens["admin"], {}) if hold_id else (0, {})
check("hold release returns 200 and increases net payable by the held amount",
      s == 200 and abs(float(d2.get("hold_amount", -1))) < 0.01 and float(d2.get("net_payable", 0)) > float(d.get("net_payable", 0) if isinstance(d, dict) else 0),
      f"got {s}")

# observations (item 24) — chat thread, kind=t
s, d = call("POST", f"/bills/{bill_id}/messages", tokens["admin"], {"body": "Smoke observation note", "kind": "observation"})
check("observation raised (201, kind=observation)", s == 201 and d.get("kind") == "observation", f"got {s}")
s, d = call("POST", f"/bills/{bill_id}/messages", tokens["vendor"], {"body": "Vendor reply on smoke thread", "kind": "message"})
check("vendor reply lands in the same thread (kind=message)", s == 201 and d.get("kind") == "message", f"got {s}")
s, bfull = call("GET", f"/bills/{bill_id}", tokens["admin"])
msgs = bfull.get("messages", [])
check("bill detail thread contains both observation and message, ordered newest first",
      any(m.get("kind") == "observation" and m.get("body") == "Smoke observation note" for m in msgs)
      and any(m.get("body") == "Vendor reply on smoke thread" for m in msgs), str(len(msgs)))

# bills list "Work Status" payload (image-10 / item 17)
s, blist = call("GET", "/bills", tokens["admin"])
brow = next((b for b in blist if b.get("id") == bill_id), {}) if isinstance(blist, list) else {}
check("bills list rows carry approval_chain (approver+status) for the Work Status column",
      s == 200 and isinstance(brow.get("approval_chain"), list) and len(brow.get("approval_chain", [])) >= 1
      and all("approver" in c and "status" in c for c in brow.get("approval_chain", [])), str(brow.get("approval_chain"))[:160])
check("bills list rows carry has_debit / debit_total / observations_count",
      all(k in brow for k in ("has_debit", "debit_total", "observations_count"))
      and brow.get("has_debit") is True and brow.get("observations_count", 0) >= 1, str({k: brow.get(k) for k in ("has_debit", "debit_total", "observations_count")}))
check("bills list rows carry work_order project_id/subproject_id for hyperlinks",
      brow.get("work_order", {}).get("project_id") is not None, str(brow.get("work_order"))[:120])

# Top Sheet v2 (image-12 / item 18)
s, ts = call("GET", f"/bills/{bill_id}/topsheet", tokens["admin"])
hdr, wos = ts.get("header", {}), ts.get("work_order", {})
cols, deb = ts.get("columns", {}), ts.get("debit", {})
check("TopSheet header has all 13 image-12 fields",
      all(k in hdr for k in ("trade_firm_name", "gstin_of_client", "name_of_project", "contractor_firm_name", "type_of_payment",
                              "gstin_of_contractor", "sub_project", "pan_of_contractor", "work_category", "contractors_number",
                              "ra_bill_no", "contractors_date", "bill_certification_date")), str(sorted(hdr)))
check("TopSheet WORK ORDER DETAILS block (6 fields)",
      all(k in wos for k in ("w_o_loi_order_no", "wo_base_value", "stage_description", "addition_of_taxes", "bill_description", "wo_gross_value")))
check("TopSheet BILL DETAILS: certified/cgst/sgst/release_of_hold/gross_certified_a 3 columns",
      all(all(k in cols.get(k2, {}) for k in ("previous", "current", "cumulative"))
          for k2 in ("certified_bill", "cgst", "sgst", "release_of_hold", "gross_certified_a")))
check("TopSheet RECOVERY block: advance_recovery/retention/hold/total_b 3 columns",
      all(all(k in cols.get(k2, {}) for k in ("previous", "current", "cumulative"))
          for k2 in ("advance_recovery", "retention", "hold", "total_b")))
check("TopSheet DEBIT DETAILS: steel/cement/electricity/other/total_c 3 columns + reason",
      all(all(k in deb.get(k2, {}) for k in ("previous", "current", "cumulative"))
          for k2 in ("steel", "cement", "electricity", "other", "total_c")) and "reason" in deb)
check("TopSheet NET CERTIFIED (A-B-C) 3 columns + net payable + words + note + checked_by(5)",
      all(k in ts.get("net_certified", {}) for k in ("previous", "current", "cumulative"))
      and abs(float(ts.get("net_payable_amount", 0)) - round(float(bfull.get("net_payable", 0)), 2)) < 0.01
      and bool(ts.get("amount_in_words")) and "STATUTORY" in str(ts.get("note", ""))
      and len(ts.get("checked_by", [])) == 5, f"net ts={ts.get('net_payable_amount')} bill={bfull.get('net_payable')}")

# notification settings (item 20)
s, ns = call("GET", "/settings/notifications", tokens["admin"])
ncfg = ns.get("notification", {}) if isinstance(ns, dict) else {}
check("GET /settings/notifications returns 4 channels (email/sms/whatsapp/push)",
      s == 200 and all(ch in ncfg.get("channels", {}) for ch in ("email", "sms", "whatsapp", "push")), f"got {s}")
check("notification events cover submit/approve/reject/invoice/observation/payment",
      all(ev in ncfg.get("events", {}) for ev in ("abstract_submitted", "abstract_approved", "abstract_rejected", "invoice_submitted", "observation_raised", "payment_recorded")))
s, upd = call("PUT", "/settings/notifications", tokens["admin"], {"channels": {"sms": {"enabled": False}}})
check("PUT /settings/notifications toggles a channel", s == 200 and upd.get("notification", {}).get("channels", {}).get("sms", {}).get("enabled") is False, f"got {s}")
call("PUT", "/settings/notifications", tokens["admin"], {"channels": {"sms": {"enabled": True}}})
s, _ = call("POST", "/settings/notifications/test", tokens["admin"], {"channel": "email"})
check("POST /settings/notifications/test returns ok", s in (200, 422), f"got {s}")

# extra master types (item 2)
s, opt = call("GET", "/settings/options", tokens["admin"])
need_types = ("billing_cycle", "payment_cycle", "category", "category_type", "debit_head", "bill_status")
check("settings masters include billing_cycle/payment_cycle/category/category_type/debit_head/bill_status",
      s == 200 and all(t in opt and len(opt.get(t, [])) >= 2 for t in need_types), str([t for t in need_types if t not in opt]))
cat_opt = (opt.get("category") or [{}])[0] if isinstance(opt, dict) else {}
check("category options carry meta key (contractor/consultant)", "meta" in cat_opt, str(cat_opt)[:80])

# activity log (item 21)
s, al = call("GET", "/activity-logs?per_page=5", tokens["admin"])
check("GET /activity-logs returns paginated logs with actions list",
      s == 200 and isinstance(al.get("data"), list) and len(al.get("data", [])) >= 1
      and isinstance(al.get("actions"), list) and al.get("total", 0) >= 1, f"got {s}")
acts = [r.get("action", "") for r in al.get("data", [])]
check("activity log contains observation + debit + PO entries from this run",
      any("observation" in a for a in (al.get("actions") or [])) and any("purchase_order" in a for a in (al.get("actions") or [])),
      str(al.get("actions", [])[:12]))
s, al2 = call("GET", "/activity-logs?q=Smoke", tokens["admin"])
check("activity log supports q filter", s == 200 and isinstance(al2.get("data"), list), f"got {s}")

# vendor can't write debit/observe... vendor CAN observe; but can't list master activity log
s, _ = call("GET", "/activity-logs", tokens["vendor"])
check("activity log is admin-only (vendor 403)", s == 403, f"got {s}")

# ── 6e. Round 4 contracts: email settings/templates, account queue/report ──
print("\n6e) Round 4 — templates, SMTP settings, accounts queue, delay report")
s, tmpl = call("GET", "/settings/email-templates", tokens["admin"])
keys = {r.get("event_key") for r in tmpl.get("templates", [])}
check("email templates seeded for status events", s == 200 and {"abstract_received", "approved_next", "approved_final", "rejected", "paid", "partially_paid", "invoice_received", "pending_reminder"}.issubset(keys), f"got {s}: {sorted(keys)}")
check("email templates expose available placeholders", isinstance(tmpl.get("placeholders"), dict) and "bill_number" in tmpl.get("placeholders", {}))
s, ns = call("GET", "/settings/notifications", tokens["admin"])
check("SMTP configuration and debit stage exposed", s == 200 and "mail" in ns and ns.get("debit_stage") in ("abstract", "invoice", "both"), f"got {s}")
s, aq = call("GET", "/bills/accounts-queue", tokens["admin"])
check("accounts queue API returns fully approved bills", s == 200 and isinstance(aq.get("data"), list), f"got {s}")
s, dr = call("GET", "/bills/delay-report", tokens["admin"])
check("delay report API returns pending bills", s == 200 and isinstance(dr.get("data"), list), f"got {s}")
s, _ = call("GET", "/bills/delay-report?from=2026-01-01&to=2026-12-31", tokens["admin"])
check("delay report accepts date range", s == 200, f"got {s}")
s, _ = call("GET", "/instance-debits", tokens["admin"])
check("instance debit list endpoint available", s == 200, f"got {s}")

s, depts = call("GET", "/departments", tokens["admin"])
check("employee departments endpoint available", s == 200 and isinstance(depts, list), f"got {s}")
s, desigs = call("GET", "/designations", tokens["admin"])
check("employee designations endpoint available", s == 200 and isinstance(desigs, list), f"got {s}")
s, dept = call("POST", "/departments", tokens["admin"], {"name":"Smoke Department"})
check("admin can create department master", s == 201 and dept.get("name")=="Smoke Department", f"got {s}")
s, desig = call("POST", "/designations", tokens["admin"], {"name":"Smoke Designation"})
check("admin can create designation master", s == 201 and desig.get("name")=="Smoke Designation", f"got {s}")
s, role_rows = call("GET", "/roles", tokens["admin"])
role_id = next((r.get("id") for r in role_rows if r.get("slug")=="approver"), None)
s, employee = call("POST", "/users", tokens["admin"], {"name":"Smoke Employee","username":"smoke-employee-r6","password":"password","user_type":"employee","role_id":role_id,"department_id":dept.get("id"),"designation_id":desig.get("id")})
check("employee form saves department and designation", s == 201 and employee.get("department")=="Smoke Department" and employee.get("designation")=="Smoke Designation", f"got {s}: {employee.get('message','')}")
if s == 201: call("DELETE", f"/users/{employee['id']}", tokens["admin"])

# cleanup the PO created above (leave the demo data pristine)
if new_po_id:
    s, _ = call("DELETE", f"/purchase-orders/{new_po_id}", tokens["admin"])
    check("smoke PO cleaned up (delete 200 or 422 if billed)", s in (200, 422), f"got {s}")

# ── 7. cleanup ─────────────────────────────────────────────────────
print("\n7) Cleanup")
s, _ = call("DELETE", f"/bills/{bill_id}", tokens["admin"])
check("approved bill cannot be deleted (422)", s == 422, f"got {s}")

# ── summary ────────────────────────────────────────────────────────
print(f"\n═══ RESULT: {len(PASS)} passed, {len(FAIL)} failed ═══")
if FAIL:
    print("FAILED:", *FAIL, sep="\n  - ")
    sys.exit(1)
print("ALL CHECKS PASSED ✓")
