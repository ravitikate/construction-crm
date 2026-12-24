'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { useEffect, useState, useCallback, useMemo } from 'react';
import AppShell from '@/components/AppShell';
import Modal from '@/components/Modal';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { confirmAction } from '@/lib/sweet-alert';
import { IcChevron, IcEye, IcEyeOff, IcPlus, IcTrash } from '@/components/Icons';

const MODULE_LABELS = {
  dashboard: 'Dashboard', projects: 'Projects', subprojects: 'Subprojects / Towers', members: 'Members',
  clients: 'Clients', billing_companies: 'Billing Companies', vendors: 'Vendors', approval_flows: 'Approval Sequence',
  budgets: 'Budgets', work_orders: 'Work Orders', purchase_orders: 'Purchase Orders', bills: 'Abstract Bills', tax_bills: 'Tax Bills',
  payments: 'Payments', permissions: 'Roles & Permissions', masters: 'Settings Masters', notifications: 'Notifications',
  activity_logs: 'Activity Log', landing: 'Landing Page',
};

export default function PermissionsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [catalogue, setCatalogue] = useState([]); // [{module, permissions:[{id,action,label,description}]}]
  const [roles, setRoles] = useState([]);
  const [roleName, setRoleName] = useState('');
  const [checked, setChecked] = useState(new Set());
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newRole, setNewRole] = useState(null);
  const [open, setOpen] = useState({}); // which module cards are expanded
  const [filter, setFilter] = useState('all'); // all | on | off

  const load = useCallback(async () => {
    try {
      const [cat, rs] = await Promise.all([apiGet('/permissions'), apiGet('/roles')]);
      setCatalogue(cat.modules); setRoles(rs);
      const first = rs.find((r) => r.slug !== 'super-admin') || rs[0];
      if (first && !roleName) { setRoleName(String(first.id)); setChecked(new Set(first.permissions.map((p) => p.id))); }
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [toast]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => { load(); }, [load]);

  const role = useMemo(() => roles.find((r) => String(r.id) === roleName), [roles, roleName]);

  const selectRole = (id) => {
    setRoleName(String(id));
    const r = roles.find((x) => String(x.id) === String(id));
    setChecked(new Set(r?.permissions?.map((p) => p.id) || []));
    setDirty(false);
  };

  const toggle = (pid) => {
    if (role?.is_protected) return;
    const next = new Set(checked);
    next.has(pid) ? next.delete(pid) : next.add(pid);
    setChecked(next); setDirty(true);
  };

  const toggleModule = (mod) => {
    if (role?.is_protected) return;
    const ids = mod.permissions.map((p) => p.id);
    const allOn = ids.every((id) => checked.has(id));
    const next = new Set(checked);
    ids.forEach((id) => (allOn ? next.delete(id) : next.add(id)));
    setChecked(next); setDirty(true);
  };

  const save = async () => {
    setBusy(true);
    try {
      await apiPut(`/roles/${role.id}`, { name: role.name, description: role.description, permission_ids: [...checked] });
      toast('Permissions saved'); setDirty(false); await load();
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const createRole = async () => {
    setBusy(true);
    try {
      await apiPost('/roles', { name: newRole.name, description: newRole.description, permission_ids: [] });
      toast('Role created'); setNewRole(null); await load();
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const deleteRole = async () => {
    if (!(await confirmAction(`Delete role "${role.name}"?`, { confirmText: 'Delete', danger: true }))) return;
    try { await apiDelete(`/roles/${role.id}`); toast('Role deleted'); await load(); } catch (e) { toast(errMsg(e), 'err'); }
  };

  const totalPerms = catalogue.reduce((s, m) => s + m.permissions.length, 0);
  const modStats = (mod) => {
    const ids = mod.permissions.map((p) => p.id);
    const onCount = ids.filter((id) => checked.has(id)).length;
    return { total: ids.length, on: onCount, all: onCount === ids.length && ids.length > 0, some: onCount > 0 && onCount < ids.length };
  };

  const visibleMods = catalogue.filter((m) => {
    const s = modStats(m);
    if (filter === 'on') return s.all;
    if (filter === 'off') return !s.all;
    return true;
  });
  const allOpen = catalogue.length > 0 && catalogue.every((m) => open[m.module]);
  const toggleAll = () => {
    const next = {};
    catalogue.forEach((m) => { next[m.module] = !allOpen; });
    setOpen(next);
  };

  return (
    <AppShell title="Permissions" crumbs={<><b>Home</b> • Settings • <b>Permissions</b></>}>
      <div className="page-head">
        <div>
          <h1>Roles &amp; Permissions</h1>
          <span className="sub">Pick a role, switch whole modules on/off at a glance, and expand a module only when you need to fine-tune its actions.</span>
        </div>
      </div>

      <div className="card card-pad mb14" style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
        <span className="strong">Configure role:</span>
        <SearchableSelect className="input" style={{ width: 240 }} value={roleName} onChange={(e) => selectRole(e.target.value)}>
          {roles.map((r) => <option key={r.id} value={r.id}>{r.name} {r.is_protected ? '🔒' : ''}</option>)}
        </SearchableSelect>
        <span className="pill blue">{checked.size} / {totalPerms} permissions</span>
        <div className="seg" role="tablist" aria-label="Filter modules">
          {[['all', 'All'], ['on', 'Full access'], ['off', 'Restricted']].map(([k, lbl]) => (
            <button key={k} className={filter === k ? 'on' : ''} onClick={() => setFilter(k)}>{lbl}</button>
          ))}
        </div>
        <div style={{ flex: 1 }} />
        <button type="button" className="btn sm icon-action" aria-label={allOpen ? 'Collapse all modules' : 'Expand all modules'} title={allOpen ? 'Collapse all modules' : 'Expand all modules'} onClick={toggleAll}>{allOpen ? <IcEyeOff /> : <IcEye />}</button>
        <button type="button" className="btn sm icon-action" aria-label="Create role" title="Create role" onClick={() => setNewRole({ name: '', description: '' })}><IcPlus /></button>
        {role && !role.is_protected && <button type="button" className="btn sm danger icon-action" aria-label="Delete role" title="Delete role" onClick={deleteRole}><IcTrash /></button>}
        <button className="btn primary" disabled={!dirty || busy || role?.is_protected} onClick={save}>{busy ? <span className="spinner" /> : dirty ? 'Save changes' : 'Saved'}</button>
      </div>

      {role?.is_protected && (
        <div className="card card-pad mb14" style={{ background: '#f0f6ff', borderColor: '#c9dcfb', color: '#1e4fbf' }}>
          ⚠ This role is protected and cannot be edited.
        </div>
      )}

      <div className="perm-grid">
        {visibleMods.map((mod) => {
          const s = modStats(mod);
          const expanded = !!open[mod.module];
          return (
            <div key={mod.module} className={`card perm-card ${s.all ? 'is-on' : ''}`}>
              <div className="perm-card-head">
                <button type="button" className="perm-expand" onClick={() => setOpen({ ...open, [mod.module]: !expanded })}
                  aria-expanded={expanded} title={expanded ? 'Hide actions' : 'Show actions'}>
                  <span className="chev" style={{ transform: expanded ? 'rotate(90deg)' : 'none' }}><IcChevron /></span>
                  <span className="nm">{MODULE_LABELS[mod.module] || mod.module}</span>
                </button>
                <span className={`pill ${s.all ? 'green' : s.some ? 'amber' : 'gray'}`}>{s.on}/{s.total}</span>
                <button type="button" role="switch" aria-checked={s.all} aria-label={`Toggle all ${MODULE_LABELS[mod.module] || mod.module} permissions`}
                  disabled={role?.is_protected}
                  className={`switch sm ${s.all ? 'on' : ''}`} onClick={() => toggleModule(mod)}>
                  <span className="knob" />
                </button>
              </div>
              {expanded && (
                <div className="perm-actions">
                  {mod.permissions.map((p) => (
                    <label key={p.id} className="perm-check" title={p.description}>
                      <input type="checkbox" className="check" checked={checked.has(p.id)} disabled={role?.is_protected} onChange={() => toggle(p.id)} />
                      <span style={{ textTransform: 'capitalize' }}>{p.action.replaceAll('_', ' ')}</span>
                    </label>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {visibleMods.length === 0 && <div className="card card-pad empty">No modules match this filter.</div>}

      {newRole && (
        <Modal title="Create role" onClose={() => setNewRole(null)}
          footer={<><button className="btn" onClick={() => setNewRole(null)}>Cancel</button><button className="btn primary" disabled={busy || !newRole.name} onClick={createRole}>Create role</button></>}>
          <div className="form-grid">
            <div className="field span-2"><label>Role name *</label><input className="input" value={newRole.name} onChange={(e) => setNewRole({ ...newRole, name: e.target.value })} placeholder="e.g. Site Engineer" /></div>
            <div className="field span-2"><label>Description</label><input className="input" value={newRole.description} onChange={(e) => setNewRole({ ...newRole, description: e.target.value })} /></div>
          </div>
        </Modal>
      )}
    </AppShell>
  );
}
