'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { confirmAction } from '@/lib/sweet-alert';
import { IcEye, IcPlus, IcTrash } from '@/components/Icons';

const MONTHS = [
  [1, 'January (Jan–Dec)'],
  [4, 'April (Apr–Mar)'],
  [7, 'July (Jul–Jun)'],
  [10, 'October (Oct–Sep)'],
];

const ACCENTS = ['primary', 'blue', 'green', 'amber', 'red'];

const uid = () => `w_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

export default function CustomDashboardSettingsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [dashboards, setDashboards] = useState([]);
  const [catalog, setCatalog] = useState({ fields: [], charts: [], tables: [] });
  const [fyMonth, setFyMonth] = useState(4);
  const [fyLabel, setFyLabel] = useState('');
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(false);

  const canCreate = !!(user?.is_admin || hasPerm(user, 'custom_dashboard', 'create') || hasPerm(user, 'custom_dashboard', 'manage'));
  const canEdit = !!(user?.is_admin || hasPerm(user, 'custom_dashboard', 'edit') || hasPerm(user, 'custom_dashboard', 'manage'));
  const canDelete = !!(user?.is_admin || hasPerm(user, 'custom_dashboard', 'delete') || hasPerm(user, 'custom_dashboard', 'manage'));
  const canFy = !!(user?.is_admin || hasPerm(user, 'custom_dashboard', 'fy_manage') || hasPerm(user, 'custom_dashboard', 'manage'));

  const load = useCallback(async () => {
    try {
      const res = await apiGet('/custom-dashboards');
      setDashboards(res.dashboards || []);
      setCatalog(res.catalog || { fields: [], charts: [], tables: [] });
      setFyMonth(res.fy_start_month || 4);
      setFyLabel(res.fy_label || '');
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const saveFy = async (nextMonth) => {
    setBusy(true);
    try {
      const res = await apiPut('/custom-dashboards/fy', { fy_start_month: Number(nextMonth) });
      setFyMonth(res.fy_start_month);
      setFyLabel(res.fy_label);
      toast(`Financial Year updated (${res.fy_label})`);
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setBusy(false);
    }
  };

  const startNew = () => {
    setEditing({
      id: null,
      name: '',
      description: '',
      is_default: dashboards.length === 0,
      config: { widgets: [] },
    });
  };

  const addWidget = (type) => {
    let w;
    if (type === 'kpi_group') {
      w = { id: uid(), type: 'kpi_group', title: 'Combined KPI Box', accent: 'primary', span: 'half', fields: ['current_bills', 'due_bills', 'delay_bills'] };
    } else if (type === 'kpi') {
      w = { id: uid(), type: 'kpi', title: '', accent: 'blue', span: 'half', field: catalog.fields[0]?.key || 'total_projects' };
    } else if (type === 'bar_chart') {
      w = { id: uid(), type: 'bar_chart', title: 'FY Timely vs Delayed Paid', chart_key: catalog.charts[0]?.key || 'fy_paid', span: 'half' };
    } else {
      w = { id: uid(), type: 'table', title: 'Due & Delayed Bills', table_key: catalog.tables[0]?.key || 'due_bills', span: 'half', limit: 5 };
    }
    setEditing((prev) => ({
      ...prev,
      config: { widgets: [...(prev.config?.widgets || []), w] },
    }));
  };

  const updateWidget = (id, patch) => {
    setEditing((prev) => ({
      ...prev,
      config: { widgets: prev.config.widgets.map((w) => (w.id === id ? { ...w, ...patch } : w)) },
    }));
  };

  const toggleGroupField = (widgetId, fieldKey) => {
    setEditing((prev) => ({
      ...prev,
      config: {
        widgets: prev.config.widgets.map((w) => {
          if (w.id !== widgetId) return w;
          const exists = (w.fields || []).includes(fieldKey);
          const fields = exists ? w.fields.filter((k) => k !== fieldKey) : [...(w.fields || []), fieldKey];
          return { ...w, fields };
        }),
      },
    }));
  };

  const moveWidget = (idx, dir) => {
    setEditing((prev) => {
      const list = [...prev.config.widgets];
      const nextIdx = idx + dir;
      if (nextIdx < 0 || nextIdx >= list.length) return prev;
      [list[idx], list[nextIdx]] = [list[nextIdx], list[idx]];
      return { ...prev, config: { widgets: list } };
    });
  };

  const removeWidget = (id) => {
    setEditing((prev) => ({
      ...prev,
      config: { widgets: prev.config.widgets.filter((w) => w.id !== id) },
    }));
  };

  const saveDashboard = async () => {
    if (!editing?.name?.trim()) {
      toast('Enter a dashboard name', 'err');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        name: editing.name.trim(),
        description: editing.description?.trim() || null,
        is_default: !!editing.is_default,
        config: editing.config,
      };
      if (editing.id) {
        await apiPut(`/custom-dashboards/${editing.id}`, payload);
        toast('Custom dashboard updated');
      } else {
        await apiPost('/custom-dashboards', payload);
        toast('Custom dashboard created');
      }
      setEditing(null);
      await load();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setBusy(false);
    }
  };

  const setDefault = async (d) => {
    try {
      await apiPost(`/custom-dashboards/${d.id}/default`, {});
      toast(`"${d.name}" set as default dashboard`);
      await load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  const removeDashboard = async (d) => {
    if (!(await confirmAction(`Delete dashboard "${d.name}"?`, { confirmText: 'Delete', danger: true }))) return;
    try {
      await apiDelete(`/custom-dashboards/${d.id}`);
      toast('Dashboard deleted');
      await load();
    } catch (e) {
      toast(errMsg(e), 'err');
    }
  };

  return (
    <AppShell title="Custom Dashboard" crumbs={<><b>Home</b> • Settings • <b>Custom Dashboard</b></>}>
      <div className="page-head">
        <div>
          <h1>Custom Dashboard Builder</h1>
          <span className="sub">Configure Financial Year (FY), combine KPI counts in boxes, choose bar graphs, and add dashboard tables.</span>
        </div>
        <div className="actions" style={{ gap: 8 }}>
          <Link className="btn" href="/custom-dashboard"><IcEye /> Preview Dashboard</Link>
          {canCreate && <button type="button" className="btn primary" onClick={startNew}><IcPlus /> New Dashboard</button>}
        </div>
      </div>

      {/* Financial Year setting */}
      <div className="card card-pad mb14">
        <div className="flex-between" style={{ gap: 12, flexWrap: 'wrap' }}>
          <div>
            <h3 className="card-title" style={{ margin: 0 }}>Financial Year (FY) Setting</h3>
            <div className="card-sub" style={{ margin: '2px 0 0' }}>
              Controls all FY bar graphs (Timely/Delayed Paid, Timely/Delayed Approved, In-TAT/Over-TAT). Current: <b>{fyLabel || '—'}</b>
            </div>
          </div>
          <select
            className="input"
            style={{ width: 220 }}
            disabled={!canFy || busy}
            value={fyMonth}
            onChange={(e) => saveFy(e.target.value)}
          >
            {MONTHS.map(([m, lbl]) => <option key={m} value={m}>{lbl}</option>)}
          </select>
        </div>
      </div>

      {/* Dashboard list */}
      {!editing && (
        <div className="card table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Dashboard Name</th>
                <th>Widgets</th>
                <th>Default</th>
                <th style={{ width: 220 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {dashboards.map((d) => (
                <tr key={d.id}>
                  <td>
                    <div className="strong">{d.name}</div>
                    {d.description && <div className="muted" style={{ fontSize: 12 }}>{d.description}</div>}
                  </td>
                  <td><span className="pill blue">{d.config?.widgets?.length || 0} widgets</span></td>
                  <td>{d.is_default ? <span className="pill green">Default</span> : <span className="muted">—</span>}</td>
                  <td>
                    <div className="flex" style={{ gap: 6, flexWrap: 'wrap' }}>
                      {canEdit && <button type="button" className="btn xs primary" onClick={() => setEditing(JSON.parse(JSON.stringify(d)))}>Edit</button>}
                      {canEdit && !d.is_default && <button type="button" className="btn xs" onClick={() => setDefault(d)}>Set Default</button>}
                      {canDelete && dashboards.length > 1 && <button type="button" className="btn xs danger icon-action" title="Delete" onClick={() => removeDashboard(d)}><IcTrash /></button>}
                    </div>
                  </td>
                </tr>
              ))}
              {!dashboards.length && <tr><td colSpan={4}><div className="empty">No custom dashboards yet.</div></td></tr>}
            </tbody>
          </table>
        </div>
      )}

      {/* Builder Editor */}
      {editing && (
        <div className="card card-pad">
          <div className="flex-between mb14" style={{ gap: 8, flexWrap: 'wrap' }}>
            <h3 className="card-title" style={{ margin: 0 }}>{editing.id ? `Edit: ${editing.name}` : 'Create Custom Dashboard'}</h3>
            <div className="flex" style={{ gap: 8 }}>
              <button type="button" className="btn" onClick={() => setEditing(null)}>Cancel</button>
              <button type="button" className="btn primary" disabled={busy} onClick={saveDashboard}>
                {busy ? <span className="spinner" /> : 'Save Dashboard'}
              </button>
            </div>
          </div>

          <div className="form-grid mb14">
            <div className="field">
              <label>Dashboard Name *</label>
              <input className="input" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="e.g. Executive Billing View" />
            </div>
            <div className="field">
              <label>Description</label>
              <input className="input" value={editing.description || ''} onChange={(e) => setEditing({ ...editing, description: e.target.value })} placeholder="Optional description" />
            </div>
          </div>

          <div className="flex" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 14 }}>
            <button type="button" className="btn sm" onClick={() => addWidget('kpi_group')}><IcPlus /> Combined KPI Box</button>
            <button type="button" className="btn sm" onClick={() => addWidget('kpi')}><IcPlus /> Single KPI Field</button>
            <button type="button" className="btn sm" onClick={() => addWidget('bar_chart')}><IcPlus /> FY Bar Graph</button>
            <button type="button" className="btn sm" onClick={() => addWidget('table')}><IcPlus /> Table Widget</button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {(editing.config?.widgets || []).map((w, idx) => (
              <div key={w.id} style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px', background: 'var(--surface-subtle)' }}>
                <div className="flex-between" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                  <div className="flex" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap', flex: 1 }}>
                    <span className="pill amber" style={{ fontSize: 10.5, textTransform: 'uppercase' }}>{w.type.replace('_', ' ')}</span>
                    <input
                      className="input sm"
                      style={{ maxWidth: 260 }}
                      value={w.title || ''}
                      placeholder="Widget title"
                      onChange={(e) => updateWidget(w.id, { title: e.target.value })}
                    />
                    <select className="input sm" style={{ width: 130 }} value={w.span || 'half'} onChange={(e) => updateWidget(w.id, { span: e.target.value })}>
                      <option value="third">1/3 width (3/row)</option>
                      <option value="half">Half width (2/row)</option>
                      <option value="full">Full width (1/row)</option>
                    </select>
                    {(w.type === 'kpi' || w.type === 'kpi_group') && (
                      <select className="input sm" style={{ width: 110 }} value={w.accent || 'primary'} onChange={(e) => updateWidget(w.id, { accent: e.target.value })}>
                        {ACCENTS.map((a) => <option key={a} value={a}>{a}</option>)}
                      </select>
                    )}
                  </div>
                  <div className="flex" style={{ gap: 5 }}>
                    <button type="button" className="btn xs" disabled={idx === 0} onClick={() => moveWidget(idx, -1)}>↑</button>
                    <button type="button" className="btn xs" disabled={idx === editing.config.widgets.length - 1} onClick={() => moveWidget(idx, 1)}>↓</button>
                    <button type="button" className="btn xs danger icon-action" onClick={() => removeWidget(w.id)}><IcTrash /></button>
                  </div>
                </div>

                {w.type === 'kpi' && (
                  <select className="input sm" style={{ maxWidth: 320 }} value={w.field || ''} onChange={(e) => updateWidget(w.id, { field: e.target.value })}>
                    {catalog.fields.map((f) => <option key={f.key} value={f.key}>{f.group} — {f.label}</option>)}
                  </select>
                )}

                {w.type === 'kpi_group' && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    {catalog.fields.map((f) => {
                      const on = (w.fields || []).includes(f.key);
                      return (
                        <button
                          key={f.key}
                          type="button"
                          className={`btn xs ${on ? 'primary' : ''}`}
                          onClick={() => toggleGroupField(w.id, f.key)}
                        >
                          {on ? '✓ ' : ''}{f.label}
                        </button>
                      );
                    })}
                  </div>
                )}

                {w.type === 'bar_chart' && (
                  <select className="input sm" style={{ maxWidth: 360 }} value={w.chart_key || 'fy_paid'} onChange={(e) => updateWidget(w.id, { chart_key: e.target.value })}>
                    {catalog.charts.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)}
                  </select>
                )}

                {w.type === 'table' && (
                  <div className="flex" style={{ gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
                    <select className="input sm" style={{ maxWidth: 320 }} value={w.table_key || 'due_bills'} onChange={(e) => updateWidget(w.id, { table_key: e.target.value })}>
                      {catalog.tables.map((t) => <option key={t.key} value={t.key}>{t.label}</option>)}
                    </select>
                    <label className="flex" style={{ gap: 6, alignItems: 'center', fontSize: 12 }}>
                      <span className="muted">Rows shown:</span>
                      <select
                        className="input sm"
                        style={{ width: 92 }}
                        value={Number(w.limit || 5)}
                        onChange={(e) => updateWidget(w.id, { limit: Number(e.target.value) })}
                      >
                        {[5, 10, 15, 20, 50].map((n) => (
                          <option key={n} value={n}>Last {n}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
              </div>
            ))}
            {!(editing.config?.widgets || []).length && (
              <div className="empty">No widgets added yet — click a button above to add KPI boxes, graphs, or tables.</div>
            )}
          </div>
        </div>
      )}
    </AppShell>
  );
}
