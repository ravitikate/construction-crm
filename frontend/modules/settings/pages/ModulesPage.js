'use client';

import { useEffect, useState, useCallback } from 'react';
import AppShell from '@/components/AppShell';
import { apiGet, apiPut } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { IcGrid, IcShield, IcChart, IcFolder, IcCart, IcSettings, IcBudget, IcOrder, IcBill } from '@/components/Icons';

const META = {
  core: { icon: IcFolder, tag: 'Foundation', owners: ['Projects', 'Towers', 'Members', 'Clients', 'Vendors', 'Products', 'Notifications', 'Dashboard'] },
  estimate: { icon: IcBudget, tag: 'Operations', owners: ['Budgets', 'Budget Excel import', 'Budget validation'] },
  order: { icon: IcOrder, tag: 'Operations', owners: ['Work orders (BOQ)', 'Purchase orders (PO)', 'PO Excel import', 'PO WBS validation', 'PO → budget commitment', 'Date extensions'] },
  billing: { icon: IcChart, tag: 'Operations', owners: ['Abstract / RA bills', 'Tax bills', 'Approvals', 'Debit notes', 'Instance debits', 'Delay report', 'Top sheets'] },
  account: { icon: IcBill, tag: 'Finance', owners: ['Accounts queue', 'Full & partly payments', 'Payment status'] },
  settings: { icon: IcSettings, tag: 'Administration', owners: ['Masters', 'Heads & WBS', 'Branding', 'Display', 'Custom dashboard', 'Email templates', 'Activity log'] },
  bidding: { icon: IcShield, tag: 'Add-on · scaffold', owners: ['Bids & tenders'] },
  planning: { icon: IcGrid, tag: 'Add-on · scaffold', owners: ['Project planning tasks'] },
};

export default function ModulesPage() {
  const { user, refresh } = useAuth();
  const toast = useToast();
  const [modules, setModules] = useState([]);
  const [busyKey, setBusyKey] = useState(null);

  const load = useCallback(async () => {
    try {
      const d = await apiGet('/modules');
      setModules(d.modules || []);
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const toggle = async (mod) => {
    if (mod.locked) return;
    setBusyKey(mod.key);
    try {
      const res = await apiPut(`/modules/${mod.key}`, { enabled: !mod.enabled });
      toast(res.message || `${mod.label} ${!mod.enabled ? 'enabled' : 'disabled'}`);
      await load();
      await refresh(); // update user.modules → sidebar & page guard react immediately
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally { setBusyKey(null); }
  };

  const enabledCount = modules.filter((m) => m.enabled).length;

  return (
    <AppShell title="Settings" crumbs={<><b>Home</b> • Settings • <b>Modules</b></>}>
      <div className="page-head">
        <div>
          <h1>Modules</h1>
          <span className="sub">Turn feature modules on or off. Changes apply instantly — no deploy, no logout.</span>
        </div>
        <div className="actions">
          <span className="pill green" style={{ fontSize: 12.5 }}>{enabledCount} of {modules.length} enabled</span>
        </div>
      </div>

      <div className="mod-grid">
        {modules.map((m) => {
          const meta = META[m.key] || { icon: IcGrid, tag: 'Module', owners: [] };
          const Icon = meta.icon;
          return (
            <div key={m.key} className={`card mod-card ${m.enabled ? 'is-on' : ''} ${m.locked ? 'is-locked' : ''}`}>
              <div className="mod-card-top">
                <div className={`mod-ico ${m.enabled ? 'on' : ''}`}><Icon size={22} /></div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="flex" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                    <span className="strong" style={{ fontSize: 15.5 }}>{m.label}</span>
                    <span className="pill gray mono" style={{ fontSize: 10.5 }}>{m.key}</span>
                  </div>
                  <div className="hint" style={{ marginTop: 2 }}>{meta.tag}</div>
                </div>
                {m.locked ? (
                  <span className="pill blue">Always on</span>
                ) : (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={m.enabled}
                    aria-label={`Toggle ${m.label} module`}
                    disabled={busyKey === m.key}
                    onClick={() => toggle(m)}
                    className={`switch ${m.enabled ? 'on' : ''}`}
                    title={m.enabled ? 'Click to switch off' : 'Click to switch on'}
                  >
                    <span className="knob" />
                  </button>
                )}
              </div>

              <div className={`mod-state ${m.enabled ? 'on' : 'off'}`}>
                {m.locked ? 'Foundation — cannot be switched off' : m.enabled ? '● Enabled — visible in the sidebar, API live' : '○ Disabled — hidden from the sidebar, API returns 404'}
              </div>

              <div className="mod-owners">
                {(meta.owners || []).map((o) => <span key={o} className="chip">{o}</span>)}
              </div>
            </div>
          );
        })}
        {modules.length === 0 && <div className="card card-pad empty" style={{ gridColumn: '1/-1' }}>Loading modules…</div>}
      </div>

      <div className="card card-pad" style={{ marginTop: 14 }}>
        <h3 className="card-title" style={{ marginBottom: 4 }}>How it works</h3>
        <ul className="muted" style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13, lineHeight: 1.7 }}>
          <li>The state is stored in the <span className="mono">modules</span> table and takes effect immediately — no deploy needed.</li>
          <li><b>Off</b> ⇒ sidebar menu hidden · pages show a “module is switched off” notice · <span className="mono">/api/*</span> routes for that module return <b>404</b> · dashboard figures fall to zero.</li>
          <li>Text defaults live in <span className="mono">backend/config/modules.php</span>; the DB row overrides them once a module is toggled.</li>
          <li>Only admins (permission <span className="mono">permissions.manage</span>) can see or change this page.</li>
        </ul>
      </div>
    </AppShell>
  );
}
