'use client';

import { useCallback, useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { apiDelete, apiGet, apiPost } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { confirmAction } from '@/lib/sweet-alert';
import { fmtDateTime } from '@/lib/format';
import { IcSend, IcTrash } from '@/components/Icons';

const PRIORITY_PILL = {
  info: 'blue',
  warning: 'amber',
  urgent: 'red',
};

const EMPTY_FORM = {
  title: '',
  body: '',
  priority: 'info',
  send_to_admin: true,
  role_ids: [],
  department_ids: [],
  designation_ids: [],
};

export default function CustomNotificationsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [roles, setRoles] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [form, setForm] = useState({ ...EMPTY_FORM });
  const [busy, setBusy] = useState(false);

  const canCreate = !!(user?.is_admin || hasPerm(user, 'custom_notifications', 'create') || hasPerm(user, 'custom_notifications', 'manage'));
  const canDelete = !!(user?.is_admin || hasPerm(user, 'custom_notifications', 'delete') || hasPerm(user, 'custom_notifications', 'manage'));

  const load = useCallback(async () => {
    try {
      const res = await apiGet('/custom-notifications');
      setRows(res.notifications || []);
      setRoles(res.roles || []);
      setDepartments(res.departments || []);
      setDesignations(res.designations || []);
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const toggleId = (key, id) => {
    setForm((prev) => {
      const list = prev[key] || [];
      const exists = list.includes(id);
      return { ...prev, [key]: exists ? list.filter((x) => x !== id) : [...list, id] };
    });
  };

  const send = async (e) => {
    e.preventDefault();
    if (!form.title.trim() || !form.body.trim()) {
      toast('Enter both title and message.', 'err');
      return;
    }
    if (!form.send_to_admin && !form.role_ids.length && !form.department_ids.length && !form.designation_ids.length) {
      toast('Select at least one target: Admin, Role, Department, or Designation.', 'err');
      return;
    }
    setBusy(true);
    try {
      const res = await apiPost('/custom-notifications', {
        ...form,
        title: form.title.trim(),
        body: form.body.trim(),
      });
      toast(res.message || 'Notification sent');
      setForm({ ...EMPTY_FORM });
      await load();
    } catch (err) {
      toast(errMsg(err), 'err');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (row) => {
    if (!(await confirmAction(`Delete "${row.title}" from history?`, { confirmText: 'Delete', danger: true }))) return;
    try {
      await apiDelete(`/custom-notifications/${row.id}`);
      toast('Notification removed from history');
      await load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  return (
    <AppShell title="Notifications" crumbs={<><b>Home</b> • <b>Notifications</b></>}>
      <div className="page-head">
        <div>
          <h1>Notifications</h1>
          <span className="sub">Send targeted in-app notifications to Admin, specific Roles, Departments, or Designations.</span>
        </div>
      </div>

      {canCreate && (
        <form className="card card-pad mb14" onSubmit={send}>
          <div className="flex-between mb14" style={{ gap: 8, flexWrap: 'wrap' }}>
            <h3 className="card-title" style={{ margin: 0 }}>Compose &amp; Send Notification</h3>
            <div className="flex" style={{ gap: 6 }}>
              {[['info', 'Info'], ['warning', 'Important'], ['urgent', 'Urgent']].map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  className={`btn sm ${form.priority === k ? (k === 'urgent' ? 'danger-solid' : k === 'warning' ? 'warning' : 'primary') : ''}`}
                  onClick={() => setForm({ ...form, priority: k })}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="form-grid mb14">
            <div className="field span-2">
              <label>Title *</label>
              <input
                className="input"
                maxLength={180}
                placeholder="e.g. Monthly billing deadline reminder"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
            <div className="field span-2">
              <label>Message *</label>
              <textarea
                className="input"
                rows={3}
                maxLength={2000}
                placeholder="Write the message to deliver to selected recipients…"
                value={form.body}
                onChange={(e) => setForm({ ...form, body: e.target.value })}
              />
            </div>
          </div>

          {/* Target Audience Picker */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: 10, marginBottom: 14 }}>
            <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px', background: 'var(--surface-subtle)' }}>
              <div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>Admin</div>
              <label className="flex" style={{ gap: 8, cursor: 'pointer', fontSize: 13 }}>
                <input
                  type="checkbox"
                  className="check"
                  checked={!!form.send_to_admin}
                  onChange={(e) => setForm({ ...form, send_to_admin: e.target.checked })}
                />
                <span>Send to all Admins / Super Admin</span>
              </label>
            </div>

            <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px', background: 'var(--surface-subtle)' }}>
              <div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>Roles</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {roles.map((r) => {
                  const on = form.role_ids.includes(r.id);
                  return (
                    <button key={r.id} type="button" className={`btn xs ${on ? 'primary' : ''}`} onClick={() => toggleId('role_ids', r.id)}>
                      {on ? '✓ ' : ''}{r.name}
                    </button>
                  );
                })}
                {!roles.length && <span className="muted" style={{ fontSize: 12 }}>No roles</span>}
              </div>
            </div>

            <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px', background: 'var(--surface-subtle)' }}>
              <div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>Departments</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {departments.map((d) => {
                  const on = form.department_ids.includes(d.id);
                  return (
                    <button key={d.id} type="button" className={`btn xs ${on ? 'primary' : ''}`} onClick={() => toggleId('department_ids', d.id)}>
                      {on ? '✓ ' : ''}{d.name}
                    </button>
                  );
                })}
                {!departments.length && <span className="muted" style={{ fontSize: 12 }}>No departments</span>}
              </div>
            </div>

            <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px', background: 'var(--surface-subtle)' }}>
              <div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>Designations</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
                {designations.map((g) => {
                  const on = form.designation_ids.includes(g.id);
                  return (
                    <button key={g.id} type="button" className={`btn xs ${on ? 'primary' : ''}`} onClick={() => toggleId('designation_ids', g.id)}>
                      {on ? '✓ ' : ''}{g.name}
                    </button>
                  );
                })}
                {!designations.length && <span className="muted" style={{ fontSize: 12 }}>No designations</span>}
              </div>
            </div>
          </div>

          <div className="flex" style={{ justifyContent: 'flex-end', gap: 8 }}>
            <button type="submit" className="btn primary" disabled={busy}>
              {busy ? <span className="spinner" /> : <><IcSend /> Send Notification</>}
            </button>
          </div>
        </form>
      )}

      {/* Sent history table */}
      <div className="card">
        <div className="card-pad" style={{ paddingBottom: 8 }}>
          <h3 className="card-title" style={{ margin: 0 }}>Sent History</h3>
          <div className="card-sub">All custom notifications and their selected audience</div>
        </div>
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Notification</th>
                <th>Audience</th>
                <th className="num">Recipients</th>
                <th style={{ whiteSpace: 'nowrap' }}>Sent By / Date</th>
                {canDelete && <th style={{ width: 60 }}></th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td style={{ minWidth: 200 }}>
                    <div className="flex" style={{ gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
                      <span className={`pill ${PRIORITY_PILL[r.priority] || 'gray'}`} style={{ fontSize: 10, textTransform: 'uppercase' }}>{r.priority}</span>
                      <b style={{ fontSize: 13 }}>{r.title}</b>
                    </div>
                    <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{r.body}</div>
                  </td>
                  <td>
                    <div className="flex" style={{ gap: 4, flexWrap: 'wrap' }}>
                      {r.send_to_admin && <span className="pill purple" style={{ fontSize: 10 }}>Admin</span>}
                      {(r.roles || []).map((x) => <span key={`r-${x}`} className="pill blue" style={{ fontSize: 10 }}>Role: {x}</span>)}
                      {(r.departments || []).map((x) => <span key={`d-${x}`} className="pill green" style={{ fontSize: 10 }}>Dept: {x}</span>)}
                      {(r.designations || []).map((x) => <span key={`g-${x}`} className="pill amber" style={{ fontSize: 10 }}>Desig: {x}</span>)}
                    </div>
                  </td>
                  <td className="num strong">{r.recipients_count}</td>
                  <td style={{ whiteSpace: 'nowrap' }}>
                    <div style={{ fontSize: 12.5 }}>{r.sender}</div>
                    <div className="muted" style={{ fontSize: 11 }}>{fmtDateTime(r.created_at)}</div>
                  </td>
                  {canDelete && (
                    <td>
                      <button type="button" className="btn xs danger icon-action" title="Delete" onClick={() => remove(r)}><IcTrash /></button>
                    </td>
                  )}
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={canDelete ? 5 : 4}><div className="empty">No custom notifications sent yet.</div></td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
