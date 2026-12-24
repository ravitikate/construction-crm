'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { useEffect, useState, useCallback, useRef } from 'react';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import Modal from '@/components/Modal';
import Link from 'next/link';
import EntityDetailsLink from '@/components/EntityDetailsLink';
import { api, apiGet, apiPost, apiPut, apiPatch, apiDelete } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { inr, inrShort, fmtDate } from '@/lib/format';
import AddableSelect from '@/components/AddableSelect';
import { useOptions } from '@/lib/options';
import { useWbsCodes } from '@/lib/wbs';
import { confirmAction } from '@/lib/sweet-alert';
import { IcAlert, IcCheckCircle, IcDownload, IcEdit, IcEye, IcPlus, IcTrash, IcUndo, IcUpload, IcX } from '@/components/Icons';

// wbs_code null = not typed yet, so the line shows its head's code from Settings (see codeOf)
const emptyItem = () => ({ budget_head: '', wbs_code: null, description: '', unit: '', quantity: 1, rate: 0, tds_percent: '', amount: 0, type: '' });

export default function BudgetsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const options = useOptions();
  const [budgets, setBudgets] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [projects, setProjects] = useState([]);
  const [subs, setSubs] = useState([]);
  const [modal, setModal] = useState(null); // { id?, mode:'manual'|'excel', ... }
  const [detail, setDetail] = useState(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const fileRef = useRef(null);
  const savingRef = useRef(false);

  const headCodes = useWbsCodes(modal?.subproject_id).filter((c) => c.depth === 0);

  const can = (a) => hasPerm(user, 'budgets', a);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (search) params.set('search', search);
      const result = await apiGet(`/budgets?${params}`);
      setBudgets(result.data || []);
      setMeta(result);
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [page, search, toast]);

  useEffect(() => { load(); }, [load]);

  const loadProjectOptions = async () => {
    const result = await apiGet('/projects?page=1&per_page=100');
    const rows = result.data || [];
    setProjects(rows);
    return rows;
  };

  const openCreate = async () => {
    let projectOptions;
    try { projectOptions = await loadProjectOptions(); } catch (e) { toast(errMsg(e), 'err'); return; }
    const p0 = projectOptions[0];
    setModal({
      mode: 'manual', project_id: p0?.id || '', subproject_id: '', title: '', notes: '',
      file: null, fileNote: '', items: [emptyItem()],
    });
  };

  const openEdit = async (row) => {
    let b = row;
    try {
      [b] = await Promise.all([apiGet(`/budgets/${row.id}`), loadProjectOptions()]);
      setProjects((current) => current.some((project) => Number(project.id) === Number(b.project_id))
        ? current : [...current, b.project]);
    } catch (e) { toast(errMsg(e), 'err'); return; }
    setModal({
      id: b.id, mode: 'manual', project_id: b.project_id, subproject_id: b.subproject_id,
      title: b.title, notes: b.notes || '', file: null, fileNote: '',
      items: (b.items || []).map((it) => ({
        budget_head: it.budget_head || '', wbs_code: it.wbs_code || '', description: it.description || '',
        unit: it.unit || '', quantity: Number(it.quantity) || 0, rate: Number(it.rate) || 0, tds_percent: it.tds_percent ?? '',
        amount: Number(it.amount) || 0, type: it.type || '',
      })),
    });
  };

  useEffect(() => {
    if (!modal?.project_id) return;
    apiGet(`/subprojects?project_id=${modal.project_id}&page=1&per_page=100`).then((result) => {
      const rows = result.data || [];
      setSubs(rows);
      setModal((m) => m ? { ...m, subproject_id: m.subproject_id || rows[0]?.id || '' } : m);
    }).catch(() => {});
  }, [modal?.project_id]);

  const setItem = (i, patch) => {
    const items = modal.items.map((it, idx) => idx === i ? { ...it, ...patch } : it);
    if ('quantity' in patch || 'rate' in patch) {
      const it = items[i];
      it.amount = Math.round((Number(it.quantity) || 0) * (Number(it.rate) || 0) * 100) / 100;
    }
    setModal({ ...modal, items });
  };
  /** A line's WBS code: as entered, else the one its head has in this tower (Settings → Heads & WBS). */
  const codeOf = (it) => {
    if (it.wbs_code !== null) return it.wbs_code;
    const own = headCodes.filter((c) => c.head === it.budget_head);
    return own.length === 1 ? own[0].code : '';
  };
  /** A code from Settings → Heads & WBS also fills in an empty head. */
  const fillHead = (i) => {
    const known = headCodes.find((c) => c.code === modal.items[i].wbs_code);
    if (known) {
      const patch = {};
      if (!modal.items[i].budget_head) patch.budget_head = known.head;
      if (known.tds_percent !== null && known.tds_percent !== undefined && (modal.items[i].tds_percent === '' || modal.items[i].tds_percent == null)) patch.tds_percent = known.tds_percent;
      if (Object.keys(patch).length) setItem(i, patch);
    }
  };
  const addItem = () => setModal({ ...modal, items: [...modal.items, emptyItem()] });
  const removeItem = (i) => setModal({ ...modal, items: modal.items.filter((_, idx) => idx !== i) });

  /** Excel → parse preview → fills the editable table (works for create AND edit). */
  const parseFile = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const d = await api('/budgets/parse', { method: 'POST', formData: fd });
      setModal((m) => ({
        ...m, file, items: d.items.map((it) => ({ ...emptyItem(), ...it, wbs_code: it.wbs_code || '' })),
        fileNote: `Loaded ${d.count} rows from ${file.name} — review below, then save.`,
      }));
      toast(`Parsed ${d.count} budget rows from Excel`);
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const save = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setBusy(true);
    try {
      const items = modal.items.filter((it) => it.description || it.budget_head || it.wbs_code).map((it) => ({ ...it, wbs_code: codeOf(it) }));
      if (modal.id) {
        await apiPut(`/budgets/${modal.id}`, { title: modal.title, notes: modal.notes, items });
        toast('Budget updated');
      } else {
        await apiPost('/budgets', {
          project_id: modal.project_id, subproject_id: modal.subproject_id, title: modal.title, notes: modal.notes, items,
        });
        toast('Budget created');
      }
      setModal(null); await load();
    } catch (e) { toast(errMsg(e), 'err'); } finally { savingRef.current = false; setBusy(false); }
  };

  const setStatus = async (b, status) => {
    try { await apiPatch(`/budgets/${b.id}/status`, { status }); toast(status === 'validated' ? 'Budget validated ✓' : 'Moved back to draft'); await load(); } catch (e) { toast(errMsg(e), 'err'); }
  };

  const del = async (b) => {
    if (!(await confirmAction('Delete this budget?', { confirmText: 'Delete', danger: true }))) return;
    try { await apiDelete(`/budgets/${b.id}`); toast('Deleted'); await load(); } catch (e) { toast(errMsg(e), 'err'); }
  };

  const openDetail = async (b) => {
    try { setDetail(await apiGet(`/budgets/${b.id}`)); } catch (e) { toast(errMsg(e), 'err'); }
  };

  const filtered = budgets;
  const lineAmount = (it) => Number(it.amount) || (Number(it.quantity) || 0) * (Number(it.rate) || 0);
  const manualTotal = modal?.items?.reduce((s, it) => s + lineAmount(it), 0) || 0;
  const filledRows = modal?.items?.filter((it) => it.description || it.budget_head || it.wbs_code).length || 0;

  return (
    <AppShell title="Budget" crumbs={<><b>Home</b> • Budget</>}>
      <div className="page-head">
        <h1>Budgets</h1>
        <span className="sub">Create budgets manually or from Excel — edit them the same way, then validate</span>
        <div className="actions">
          <input className="input" style={{ width: 200 }} placeholder="Search budgets…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <Link className="btn" href="/settings/wbs">Heads & WBS</Link>
          {can('create') && <button className="btn primary" onClick={openCreate}>+ New Budget</button>}
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>#</th><th>Project</th><th>Sub Project</th><th className="num">Budget Amount</th><th className="num">Committed</th><th className="num">Paid</th><th>Status</th><th>Actions</th></tr></thead>
            <tbody>
              {filtered.map((b, i) => (
                <tr key={b.id}>
                  <td className="muted">{(page - 1) * (meta?.per_page || 50) + i + 1}</td>
                  <td><EntityDetailsLink entity="project" className="hl-link" href={`/projects/${b.project?.id}`}>{b.project?.name}</EntityDetailsLink></td>
                  <td>{b.subproject?.id ? <EntityDetailsLink entity="subproject" className="hl-link" href={`/subprojects/${b.subproject.id}`}>{b.subproject.name}</EntityDetailsLink> : '—'}</td>
                  <td className="num strong">{inr(b.total_amount)}<div className="muted" style={{ fontSize: 11, fontWeight: 400 }}>{b.items_count} items</div></td>
                  <td className="num">{inr(b.committed_amount)}</td>
                  <td className="num">{inr(b.paid_amount)}</td>
                  <td>
                    {b.status === 'validated'
                      ? <span className="pill green" title="Validated"><IcCheckCircle /> Validated</span>
                      : <span className="pill amber" title="Not validated"><IcAlert /> Not validated</span>}
                  </td>
                  <td>
                    <div className="flex" style={{ gap: 5 }}>
                      <button className="btn xs icon-action" aria-label="View budget" title="View budget details" onClick={() => openDetail(b)}><IcEye /></button>
                      {can('edit') && <button className="btn xs icon-action" aria-label="Edit budget" title="Edit budget" onClick={() => openEdit(b)}><IcEdit /></button>}
                      {can('validate') && b.status === 'draft' && <button className="btn xs green icon-action" aria-label="Validate budget" title="Validate budget" onClick={() => setStatus(b, 'validated')}><IcCheckCircle /></button>}
                      {can('validate') && b.status === 'validated' && <button className="btn xs icon-action" aria-label="Move budget to draft" title="Move back to draft" onClick={() => setStatus(b, 'draft')}><IcUndo /></button>}
                      {can('delete') && <button className="btn xs danger icon-action" aria-label="Delete budget" title="Delete budget" onClick={() => del(b)}><IcTrash /></button>}
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && <tr><td colSpan={8}><div className="empty"><div className="big">📊</div>No budgets yet. Create one manually or upload an Excel sheet.</div></td></tr>}
            </tbody>
          </table>
        </div>
        <PaginationControls meta={meta} itemCount={filtered.length} onPageChange={setPage} />
      </div>

      {/* Create / Edit modal */}
      {modal && (
        <Modal size="xl" title={modal.id ? `Edit Budget — ${modal.title}` : 'New Budget'} onClose={() => setModal(null)}
          footer={<><button className="btn" onClick={() => setModal(null)}>Cancel</button>
            <button className="btn primary" disabled={busy || !modal.title || !modal.subproject_id || filledRows === 0} onClick={save}>
              {busy ? <span className="spinner" /> : modal.id ? 'Save Changes' : 'Create Budget'}
            </button></>}>
          <div className="form-grid" style={{ marginBottom: 14 }}>
            <div className="field"><label>Project *</label>
              <SearchableSelect className="input" disabled={!!modal.id} value={modal.project_id} onChange={(e) => setModal({ ...modal, project_id: e.target.value, subproject_id: '' })}>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </SearchableSelect>
            </div>
            <div className="field"><label>Sub Project (Tower) *</label>
              <SearchableSelect className="input" disabled={!!modal.id} value={modal.subproject_id} onChange={(e) => setModal({ ...modal, subproject_id: e.target.value })}>
                <option value="">Select tower…</option>
                {subs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </SearchableSelect>
            </div>
            <div className="field span-2"><label>Budget title *</label><input className="input" value={modal.title} onChange={(e) => setModal({ ...modal, title: e.target.value })} placeholder="e.g. Tower 4 — Revised Budget FY 26-27" /></div>
          </div>

          <div className="flex-between" style={{ marginBottom: 10, flexWrap: 'wrap' }}>
            <div>
              <b>Budget lines</b> <span className="muted" style={{ fontSize: 12 }}>— choose how to enter them</span>
            </div>
            <div className="flex" style={{ gap: 8 }}>
              <div className="seg">
                <button type="button" disabled={busy} className={modal.mode === 'manual' ? 'on' : ''} onClick={() => setModal({ ...modal, mode: 'manual' })}>Manual entry</button>
                <button type="button" disabled={busy} className={modal.mode === 'excel' ? 'on' : ''} onClick={() => setModal({ ...modal, mode: 'excel' })}>Excel upload</button>
              </div>
              {modal.mode === 'excel' && (
                <>
                  <button type="button" className="btn sm icon-action" disabled={busy} aria-label="Choose budget Excel file" title="Choose budget Excel file" onClick={() => fileRef.current?.click()}><IcUpload /></button>
                  <a className="btn sm icon-action" href="/samples/sample-budget.xlsx" download aria-label="Download sample budget Excel" title="Download sample budget Excel"><IcDownload /></a>
                  <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.txt" style={{ display: 'none' }}
                    onChange={(e) => { parseFile(e.target.files[0]); e.target.value = ''; }} />
                </>
              )}
            </div>
          </div>

          {modal.mode === 'excel' && (
            <div className="card card-pad" style={{ borderStyle: 'dashed', textAlign: 'center', boxShadow: 'none', cursor: 'pointer', marginBottom: 12, padding: 14 }}
              onClick={() => fileRef.current?.click()}>
              <div style={{ fontSize: 24 }}>📄</div>
              <div className="strong" style={{ marginTop: 2 }}>{modal.file ? modal.file.name : 'Click to choose .xlsx / .xls / .csv'}</div>
              <div className="hint">Header row: WBS | Budget Head | Description | Unit | Quantity | Rates | TDS % (optional) | Amount | Type.</div>
              {modal.fileNote && <div className="pill green" style={{ marginTop: 8 }}>✓ {modal.fileNote}</div>}
            </div>
          )}

          {modal.mode === 'manual' && (
            <>
              <datalist id="head-codes">{headCodes.map((c) => <option key={c.id} value={c.code}>{c.head}</option>)}</datalist>
              <div className="table-wrap card" style={{ boxShadow: 'none', maxHeight: 340, overflowY: 'auto' }}>
                <table className="tbl">
                  <thead><tr><th>Budget Head</th><th>WBS</th><th>Description</th><th style={{ width: 130 }}>Unit</th><th style={{ width: 90 }}>Qty</th><th style={{ width: 110 }}>Rate</th><th style={{ width: 92 }}>TDS %</th><th className="num">Amount</th><th></th></tr></thead>
                  <tbody>
                    {modal.items.map((it, i) => (
                      <tr key={i}>
                        <td>
                          {options.budget_head ? (
                            <AddableSelect size="sm" style={{ minWidth: 190 }} value={it.budget_head} valueKey="label" options={options.budget_head}
                              addType="budget_head" addTitle="Add budget head" placeholder="—"
                              onChange={(v) => setItem(i, { budget_head: v })} />
                          ) : <input className="input sm" value={it.budget_head} onChange={(e) => setItem(i, { budget_head: e.target.value })} placeholder="Earth Work" />}
                        </td>
                        <td>
                          <input className="input sm" style={{ width: 140 }} list="head-codes" value={codeOf(it)} onChange={(e) => setItem(i, { wbs_code: e.target.value })} placeholder="PL1378-Bldg-1" onBlur={() => fillHead(i)} />
                        </td>
                        <td><input className="input sm" value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} /></td>
                        <td>
                          <AddableSelect size="sm" value={it.unit} valueKey="label" options={options.unit}
                            addType="unit" addTitle="Add unit" placeholder="—"
                            onChange={(v) => setItem(i, { unit: v })} />
                        </td>
                        <td><input className="input sm" type="number" value={it.quantity} onChange={(e) => setItem(i, { quantity: e.target.value })} /></td>
                        <td><input className="input sm" type="number" value={it.rate} onChange={(e) => setItem(i, { rate: e.target.value })} /></td>
                        <td>
                          <select className="input sm" aria-label="TDS %" value={it.tds_percent ?? ''} onChange={(e) => setItem(i, { tds_percent: e.target.value })}>
                            <option value="">—</option>
                            {(options.tds_rate || []).map((r) => <option key={r.id} value={r.value}>{Number(r.value)}%</option>)}
                          </select>
                        </td>
                        <td className="num strong">{inr(lineAmount(it), false)}</td>
                        <td><button type="button" className="btn xs danger icon-action" aria-label="Remove budget row" title="Remove row" onClick={() => removeItem(i)}><IcX /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="flex-between mt14" style={{ flexWrap: 'wrap', gap: 8 }}>
                <button type="button" className="btn sm icon-action" aria-label="Add budget line" title="Add budget line" onClick={addItem}><IcPlus /></button>
                <div className="sum-strip">
                  <div><div className="k">Lines</div><div className="v">{filledRows}</div></div>
                  <div><div className="k">Total</div><div className="v big">{inr(manualTotal)}</div></div>
                </div>
              </div>
            </>
          )}
        </Modal>
      )}

      {/* Detail modal */}
      {detail && (
        <Modal size="xl" title={`Budget — ${detail.project?.name || ''} / ${detail.subproject?.name || ''}`} onClose={() => setDetail(null)}>
          <div className="flex" style={{ gap: 20, marginBottom: 12, flexWrap: 'wrap' }}>
            <div><span className="muted">Project: </span><b>{detail.project?.name}</b></div>
            <div><span className="muted">Tower: </span><b>{detail.subproject?.name}</b></div>
            <div><span className="muted">Status: </span>{detail.status === 'validated'
              ? <span className="pill green"><IcCheckCircle /> Validated</span>
              : <span className="pill amber"><IcAlert /> Not validated</span>}</div>
            <div><span className="muted">Created: </span>{fmtDate(detail.created_at)}</div>
          </div>
          <div className="table-wrap card" style={{ boxShadow: 'none', maxHeight: 480, overflowY: 'auto' }}>
            <table className="tbl">
              <thead><tr><th>Sr</th><th>Budget Head</th><th>WBS</th><th>Description</th><th>Unit</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">TDS %</th><th className="num">Amount</th><th>Type</th></tr></thead>
              <tbody>
                {detail.items?.map((it) => (
                  <tr key={it.id}>
                    <td className="muted">{it.sr_no}</td>
                    <td className="strong">{it.budget_head || '—'}</td>
                    <td className="mono">{it.wbs_code || '—'}</td>
                    <td>{it.description}</td>
                    <td>{it.unit || '—'}</td>
                    <td className="num">{Number(it.quantity)}</td>
                    <td className="num">{inr(it.rate, false)}</td>
                    <td className="num">{it.tds_percent !== null && it.tds_percent !== undefined && it.tds_percent !== '' ? `${Number(it.tds_percent)}%` : '—'}</td>
                    <td className="num strong">{inr(it.amount, false)}</td>
                    <td>{it.type ? <span className="pill blue">{it.type}</span> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex-between mt14">
            <div className="muted">Committed: {inr(detail.committed_amount)} • Paid: {inr(detail.paid_amount)}</div>
            <div style={{ fontSize: 17, fontWeight: 800 }}>Total: {inr(detail.total_amount)}</div>
          </div>
        </Modal>
      )}
    </AppShell>
  );
}
