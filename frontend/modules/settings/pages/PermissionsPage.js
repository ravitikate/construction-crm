'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { useEffect, useState, useCallback, useMemo, useRef } from 'react';
import AppShell from '@/components/AppShell';
import Modal from '@/components/Modal';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { confirmAction } from '@/lib/sweet-alert';
import { IcChevron, IcEye, IcEyeOff, IcPlus, IcTrash } from '@/components/Icons';

const MODULE_LABELS = {
  dashboard: 'Dashboard', custom_dashboard: 'Custom Dashboard', projects: 'Projects', subprojects: 'Subprojects / Towers', members: 'Members',
  clients: 'Clients', billing_companies: 'Billing Companies', vendors: 'Vendors', products: 'Products Catalog',
  approval_flows: 'Approval Sequence', budgets: 'Budgets', work_orders: 'Work Orders', purchase_orders: 'Purchase Orders',
  date_extensions: 'Date Extensions', bills: 'Abstract Bills', tax_bills: 'Tax Bills',
  instance_debits: 'Instance Debits', payments: 'Payments', wbs: 'Heads & WBS',
  permissions: 'Roles & Permissions', modules: 'Modules Manager', masters: 'Settings Masters',
  branding: 'Branding Settings', display_settings: 'Display Settings',
  notification_settings: 'Notification Settings', custom_notifications: 'Notifications', email_templates: 'Email Templates',
  notifications: 'Notifications', activity_logs: 'Activity Log', landing: 'Landing Page', saas: 'SaaS Platform (Super Admin)',
};

// Map each permission module to the system module that owns it (disabled modules auto-hide here)
const PERMISSION_OWNER_MODULE = {
  budgets: 'estimate',
  work_orders: 'order',
  purchase_orders: 'order',
  date_extensions: 'order',
  bills: 'billing',
  tax_bills: 'billing',
  approval_flows: 'billing',
  instance_debits: 'billing',
  payments: 'account',
  masters: 'settings',
  wbs: 'settings',
  branding: 'settings',
  display_settings: 'settings',
  notification_settings: 'settings',
  email_templates: 'settings',
  activity_logs: 'settings',
  landing: 'settings',
  bids: 'bidding',
  planning: 'planning',
};

export default function PermissionsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const canCreateRole = !!(user?.is_admin || hasPerm(user, 'permissions', 'create') || hasPerm(user, 'permissions', 'manage'));
  const canEditRole = !!(user?.is_admin || hasPerm(user, 'permissions', 'edit') || hasPerm(user, 'permissions', 'manage'));
  const [catalogue, setCatalogue] = useState([]); // [{module, permissions:[{id,action,label,description}]}]
  const [roles, setRoles] = useState([]);
  const [roleName, setRoleName] = useState('');
  const [checked, setChecked] = useState(new Set());
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [newRole, setNewRole] = useState(null);
  const [open, setOpen] = useState({}); // which module cards are expanded
  const [filter, setFilter] = useState('all'); // all | on | off
  const [saveState, setSaveState] = useState('saved'); // saved | pending | saving | error
  const autoSaveTimerRef = useRef(null);
  const saveSeqRef = useRef(0);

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
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    setRoleName(String(id));
    const r = roles.find((x) => String(x.id) === String(id));
    setChecked(new Set(r?.permissions?.map((p) => p.id) || []));
    setDirty(false);
    setSaveState('saved');
  };

  const persistPermissions = useCallback(async (targetRole, nextChecked) => {
    if (!targetRole || targetRole.is_protected) return;
    const seq = ++saveSeqRef.current;
    const ids = [...nextChecked];
    setSaveState('saving');
    setBusy(true);
    try {
      const updated = await apiPut(`/roles/${targetRole.id}`, {
        name: targetRole.name,
        description: targetRole.description,
        permission_ids: ids,
      });
      if (seq !== saveSeqRef.current) return;
      setRoles((prev) => prev.map((r) => (r.id === targetRole.id ? { ...r, permissions: updated?.permissions || r.permissions.filter((p) => nextChecked.has(p.id)) } : r)));
      // Keep local role permissions synced even if API returns a minimal payload
      if (!updated?.permissions) {
        const permMap = new Map(catalogue.flatMap((m) => m.permissions).map((p) => [p.id, p]));
        setRoles((prev) => prev.map((r) => (r.id === targetRole.id ? { ...r, permissions: ids.map((pid) => permMap.get(pid)).filter(Boolean) } : r)));
      }
      setDirty(false);
      setSaveState('saved');
      toast('Permissions saved');
    } catch (e) {
      if (seq !== saveSeqRef.current) return;
      setSaveState('error');
      toast(errMsg(e), 'err');
    } finally {
      if (seq === saveSeqRef.current) setBusy(false);
    }
  }, [catalogue, toast]);

  const scheduleAutoSave = (nextChecked) => {
    if (!role || role.is_protected) return;
    setDirty(true);
    setSaveState('pending');
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
    const targetRole = role;
    autoSaveTimerRef.current = setTimeout(() => {
      autoSaveTimerRef.current = null;
      persistPermissions(targetRole, nextChecked);
    }, 350);
  };

  useEffect(() => () => {
    if (autoSaveTimerRef.current) clearTimeout(autoSaveTimerRef.current);
  }, []);

  const toggle = (pid) => {
    if (role?.is_protected) return;
    const next = new Set(checked);
    next.has(pid) ? next.delete(pid) : next.add(pid);
    setChecked(next);
    scheduleAutoSave(next);
  };

  const toggleModule = (mod) => {
    if (role?.is_protected) return;
    const ids = mod.permissions.map((p) => p.id);
    const allOn = ids.every((id) => checked.has(id));
    const next = new Set(checked);
    ids.forEach((id) => (allOn ? next.delete(id) : next.add(id)));
    setChecked(next);
    scheduleAutoSave(next);
  };

  const save = async () => {
    if (autoSaveTimerRef.current) {
      clearTimeout(autoSaveTimerRef.current);
      autoSaveTimerRef.current = null;
    }
    await persistPermissions(role, checked);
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
    const ownerMod = PERMISSION_OWNER_MODULE[m.module];
    if (ownerMod && user?.modules && ownerMod in user.modules && !user.modules[ownerMod]) {
      return false;
    }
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
        {canCreateRole && <button type="button" className="btn sm icon-action" aria-label="Create role" title="Create role" onClick={() => setNewRole({ name: '', description: '' })}><IcPlus /></button>}
        {role && !role.is_protected && <button type="button" className="btn sm danger icon-action" aria-label="Delete role" title="Delete role" onClick={deleteRole}><IcTrash /></button>}
        <button
          type="button"
          className={`btn ${saveState === 'error' ? 'danger-solid' : saveState === 'saved' ? 'primary' : ''}`}
          disabled={saveState === 'saved' || busy || role?.is_protected}
          onClick={save}
          title="Permissions auto-save when you toggle any checkbox or module switch"
        >
          {saveState === 'saving'
            ? <><span className="spinner" /> Saving…</>
            : saveState === 'pending'
              ? 'Saving…'
              : saveState === 'error'
                ? 'Retry save'
                : '✓ Auto-saved'}
        </button>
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
                  disabled={role?.is_protected || !canEditRole}
                  className={`switch sm ${s.all ? 'on' : ''}`} onClick={() => toggleModule(mod)}>
                  <span className="knob" />
                </button>
              </div>
              {expanded && (
                <div className="perm-actions">
                  {mod.permissions.map((p) => (
                    <label key={p.id} className="perm-check" title={p.description}>
                      <input type="checkbox" className="check" checked={checked.has(p.id)} disabled={role?.is_protected || !canEditRole} onChange={() => toggle(p.id)} />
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
