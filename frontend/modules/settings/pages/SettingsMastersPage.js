'use client';

import { useEffect, useState, useCallback } from 'react';
import AppShell from '@/components/AppShell';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { loadOptions } from '@/lib/options';
import { confirmAction } from '@/lib/sweet-alert';
import { IcCheck, IcEdit, IcEye, IcEyeOff, IcTrash, IcX } from '@/components/Icons';

const TYPES = [
  { key: 'location', label: 'Locations', kind: 'text', group: 'General', hint: 'Shown in the Location dropdown on projects, towers and clients' },
  { key: 'unit', label: 'Units', kind: 'text', group: 'General', hint: 'Shown in Unit dropdowns on budgets and BOQ lines' },
  { key: 'gst_rate', label: 'GST %', kind: 'percent', group: 'General', hint: 'Shown in the GST % dropdown on BOQ lines' },
  { key: 'retention_rate', label: 'Retention %', kind: 'percent', group: 'General', hint: 'Shown in the Retention % dropdown on BOQ lines' },
  { key: 'billing_cycle', label: 'Billing Cycle', kind: 'text', group: 'Work order / PO', hint: 'Billing cycle choices on work orders and purchase orders' },
  { key: 'payment_cycle', label: 'Payment Cycle', kind: 'text', group: 'Work order / PO', hint: 'Payment duration choices on work orders and purchase orders' },
  { key: 'category', label: 'Category', kind: 'meta', group: 'Work order / PO', hint: 'Vendor category on work orders — label shown, key stored (e.g. contractor / consultant)' },
  { key: 'category_type', label: 'Category Type', kind: 'meta', group: 'Work order / PO', hint: 'Work type — material, labour or material + labour' },
  { key: 'bill_status', label: 'Bill Approval Status', kind: 'text', group: 'Billing', hint: 'Bill approval statuses shown on bills (e.g. Approved, Unapproved, Partially Paid, Paid)' },
  { key: 'debit_head', label: 'Debit Details', kind: 'text', group: 'Billing', hint: 'Debit items available in the Debit Details popup on bills (Steel, Cement, Electricity, Safety, Quality, …)' },
];

export default function SettingsMastersPage() {
  const toast = useToast();
  const [tab, setTab] = useState('location');
  const [items, setItems] = useState([]);
  const [newLabel, setNewLabel] = useState('');
  const [newValue, setNewValue] = useState('');
  const [newMeta, setNewMeta] = useState('');
  const [edit, setEdit] = useState(null); // {id, label, value, meta}
  const [busy, setBusy] = useState(false);

  const meta = TYPES.find((t) => t.key === tab);
  const groups = [...new Set(TYPES.map((t) => t.group))];

  const load = useCallback(async () => {
    try { setItems(await apiGet(`/settings/options/${tab}`)); } catch (e) { toast(errMsg(e), 'err'); }
  }, [tab, toast]);

  useEffect(() => { setItems([]); setNewLabel(''); setNewValue(''); setNewMeta(''); setEdit(null); load(); }, [load]);

  const add = async () => {
    setBusy(true);
    try {
      let body;
      if (meta.kind === 'percent') body = { type: tab, label: `${Number(newValue)}%`, value: Number(newValue) };
      else if (meta.kind === 'meta') body = { type: tab, label: newLabel.trim(), meta: (newMeta.trim() || newLabel.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_')) };
      else body = { type: tab, label: newLabel.trim() };
      await apiPost('/settings/options', body);
      setNewLabel(''); setNewValue(''); setNewMeta('');
      toast('Added'); await load(); loadOptions(true);
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const saveEdit = async () => {
    setBusy(true);
    try {
      const body = { label: edit.label, value: meta.kind === 'percent' ? Number(edit.value) : null };
      if (meta.kind === 'meta') body.meta = edit.meta;
      await apiPut(`/settings/options/${edit.id}`, body);
      toast('Saved'); setEdit(null); await load(); loadOptions(true);
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const toggle = async (it) => {
    try {
      await apiPut(`/settings/options/${it.id}`, { label: it.label, value: it.value, is_active: !it.is_active });
      await load(); loadOptions(true);
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const del = async (it) => {
    if (!(await confirmAction(`Delete "${it.label}"?`, { confirmText: 'Delete', danger: true }))) return;
    try { await apiDelete(`/settings/options/${it.id}`); toast('Deleted'); await load(); loadOptions(true); } catch (e) { toast(errMsg(e), 'err'); }
  };

  const canAdd = meta.kind === 'percent'
    ? (newValue !== '' && Number(newValue) >= 0 && Number(newValue) <= 100)
    : !!newLabel.trim();

  const colCount = meta.kind === 'percent' ? 5 : 4;

  return (
    <AppShell title="Settings" crumbs={<><b>Home</b> • Settings • <b>Masters</b></>}>
      <div className="page-head">
        <div>
          <h1>Dropdown Masters</h1>
          <span className="sub">Locations, units, GST %, billing &amp; payment cycles, categories, bill statuses and debit details. Each list can also be extended from the “＋” button inside the dropdown itself.</span>
        </div>
      </div>

      {groups.map((g) => (
        <div key={g} className="mb8">
          <div className="hint" style={{ fontWeight: 700, textTransform: 'uppercase', letterSpacing: '.05em', marginBottom: 4 }}>{g}</div>
          <div className="tabs" style={{ marginBottom: 14 }}>
            {TYPES.filter((t) => t.group === g).map((t) => (
              <button key={t.key} className={tab === t.key ? 'on' : ''} onClick={() => setTab(t.key)}>{t.label}</button>
            ))}
          </div>
        </div>
      ))}

      <div className="card card-pad" style={{ marginBottom: 14 }}>
        <div className="hint" style={{ marginBottom: 8 }}>{meta.hint}</div>
        <div className="flex" style={{ gap: 8, flexWrap: 'wrap' }}>
          {meta.kind === 'percent' ? (
            <div className="flex" style={{ gap: 6 }}>
              <input className="input" style={{ width: 130 }} type="number" min="0" max="100" step="0.01"
                placeholder="Percentage e.g. 18" value={newValue} onChange={(e) => setNewValue(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && canAdd && add()} />
              <span style={{ fontWeight: 700 }}>%</span>
            </div>
          ) : (
            <>
              <input className="input" style={{ flex: 1, minWidth: 200 }} placeholder={`New ${meta.label.toLowerCase()} label…`}
                value={newLabel} onChange={(e) => setNewLabel(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && canAdd && add()} />
              {meta.kind === 'meta' && (
                <input className="input" style={{ width: 200 }} placeholder="Key stored e.g. contractor (optional)"
                  value={newMeta} onChange={(e) => setNewMeta(e.target.value)} />
              )}
            </>
          )}
          <button className="btn primary" disabled={busy || !canAdd} onClick={add}>{busy ? <span className="spinner" /> : '+ Add'}</button>
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>#</th><th>Value</th>
                {meta.kind === 'percent' && <th className="num">Rate</th>}
                {meta.kind === 'meta' && <th>Stored key</th>}
                <th>Status</th><th style={{ width: 190 }}></th>
              </tr>
            </thead>
            <tbody>
              {items.map((it, i) => (
                <tr key={it.id}>
                  <td className="muted">{i + 1}</td>
                  {edit?.id === it.id ? (
                    <>
                      <td>
                        {meta.kind === 'percent'
                          ? <input className="input sm" style={{ width: 100 }} type="number" value={edit.value} onChange={(e) => setEdit({ ...edit, value: e.target.value })} />
                          : <input className="input sm" value={edit.label} onChange={(e) => setEdit({ ...edit, label: e.target.value })} />}
                      </td>
                      {meta.kind === 'percent' && <td />}
                      {meta.kind === 'meta' && (
                        <td><input className="input sm" value={edit.meta || ''} onChange={(e) => setEdit({ ...edit, meta: e.target.value })} /></td>
                      )}
                    </>
                  ) : (
                    <>
                      <td className="strong">{it.label}</td>
                      {meta.kind === 'percent' && <td className="num">{Number(it.value)}%</td>}
                      {meta.kind === 'meta' && <td className="mono muted" style={{ fontSize: 12 }}>{it.meta || '—'}</td>}
                    </>
                  )}
                  <td>{it.is_active ? <span className="pill green">Active</span> : <span className="pill gray">Hidden</span>}</td>
                  <td>
                    <div className="flex" style={{ gap: 5 }}>
                      {edit?.id === it.id ? (
                        <>
                          <button type="button" className="btn xs primary icon-action" disabled={busy} aria-label="Save changes" title="Save changes" onClick={saveEdit}><IcCheck /></button>
                          <button type="button" className="btn xs icon-action" aria-label="Cancel edit" title="Cancel edit" onClick={() => setEdit(null)}><IcX /></button>
                        </>
                      ) : (
                        <>
                          <button type="button" className="btn xs icon-action" aria-label="Edit option" title="Edit option" onClick={() => setEdit({ id: it.id, label: it.label, value: it.value ?? '', meta: it.meta || '' })}><IcEdit /></button>
                          <button type="button" className="btn xs icon-action" aria-label={it.is_active ? 'Hide option' : 'Show option'} title={it.is_active ? 'Hide option' : 'Show option'} onClick={() => toggle(it)}>{it.is_active ? <IcEyeOff /> : <IcEye />}</button>
                          <button type="button" className="btn xs danger icon-action" aria-label="Delete option" title="Delete option" onClick={() => del(it)}><IcTrash /></button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={colCount}><div className="empty">Nothing here yet — add the first {meta.label.toLowerCase()} above.</div></td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
