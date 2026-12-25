'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { Fragment, useEffect, useState, useCallback, useRef } from 'react';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import Modal from '@/components/Modal';
import Link from 'next/link';
import EntityDetailsLink from '@/components/EntityDetailsLink';
import { useExpandableRows, RowToggle } from '@/components/DataTableControls';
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
const emptyItem = () => ({ budget_head: '', wbs_code: null, amount: 0, type: '' });

export default function BudgetsPage({ embedded = false, defaultProjectId = '', defaultSubprojectId = '', readOnly = false } = {}) {
  const { user } = useAuth();
  const toast = useToast();
  const rowExp = useExpandableRows();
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
  const [wbsRefreshKey, setWbsRefreshKey] = useState(0);
  const [wbsDraft, setWbsDraft] = useState(null);
  const fileRef = useRef(null);
  const savingRef = useRef(false);

  const allWbsCodes = useWbsCodes(modal?.subproject_id, wbsRefreshKey);
  const headCodes = allWbsCodes.filter((c) => c.depth === 0);

  useEffect(() => { setWbsDraft(null); }, [modal?.subproject_id]);

  const can = (a) => hasPerm(user, 'budgets', a);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (defaultProjectId) params.set('project_id', String(defaultProjectId));
      if (defaultSubprojectId) params.set('subproject_id', String(defaultSubprojectId));
      if (search) params.set('search', search);
      const result = await apiGet(`/budgets?${params}`);
      setBudgets(result.data || []);
      setMeta(result);
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [page, search, defaultProjectId, defaultSubprojectId, toast]);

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
    const p0 = (defaultProjectId && projectOptions.find((p) => String(p.id) === String(defaultProjectId))) || projectOptions[0];
    setModal({
      mode: 'manual', project_id: p0?.id || '', subproject_id: defaultSubprojectId ? Number(defaultSubprojectId) : '', title: '', notes: '',
      file: null, fileNote: '', fileError: '', items: [emptyItem()],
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
      title: b.title, notes: b.notes || '', file: null, fileNote: '', fileError: '',
      items: (b.items || []).map((it) => ({
        budget_head: it.budget_head || '', wbs_code: it.wbs_code || '',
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
    setModal({ ...modal, items });
  };
  const selectedProject = projects.find((p) => String(p.id) === String(modal?.project_id));
  const selectedSub = subs.find((s) => String(s.id) === String(modal?.subproject_id));
  const subHeadIds = (selectedSub?.budget_head_ids || []).map(Number).filter(Boolean);
  const projHeadIds = (selectedProject?.budget_head_ids || []).map(Number).filter(Boolean);
  const allowedHeadIds = subHeadIds.length > 0 ? subHeadIds : projHeadIds;
  const allowedBudgetHeads = (modal?.project_id || modal?.subproject_id)
    ? (allowedHeadIds.length > 0
      ? (options.budget_head || []).filter((h) => allowedHeadIds.includes(Number(h.id)))
      : [])
    : (options.budget_head || []);

  const wbsOptionsForHead = (budgetHead) => {
    const key = String(budgetHead || '').trim().toLowerCase();
    if (!key) return [];
    return headCodes.filter((c) =>
      String(c.head || '').trim().toLowerCase() === key
    );
  };

  /** A line's WBS code: as entered, else the one its head has in this tower (Settings → Heads & WBS). */
  const codeOf = (it) => {
    const own = wbsOptionsForHead(it.budget_head);
    if (it.wbs_code && own.some((code) => code.code === it.wbs_code)) return it.wbs_code;
    return own.length === 1 ? own[0].code : '';
  };
  /** A code from Settings → Heads & WBS also fills in an empty head. */
  const fillHead = (i) => {
    const known = headCodes.find((c) => c.code === modal.items[i].wbs_code);
    if (known) {
      const patch = {};
      if (!modal.items[i].budget_head) patch.budget_head = known.head;
      if (Object.keys(patch).length) setItem(i, patch);
    }
  };
  const addItem = () => setModal({ ...modal, items: [...modal.items, emptyItem()] });
  const removeItem = (i) => setModal({ ...modal, items: modal.items.filter((_, idx) => idx !== i) });
  const createMainWbs = async (index) => {
    const item = modal.items[index];
    const code = String(wbsDraft?.code || '').trim();
    const head = allowedBudgetHeads.find((option) => option.label === item?.budget_head);
    if (!head || !code || !modal.subproject_id) {
      toast('Select a budget head and enter a main WBS code.', 'err');
      return;
    }

    setBusy(true);
    try {
      await apiPost('/settings/wbs/main', {
        subproject_id: modal.subproject_id,
        budget_head_id: head.id,
        code,
      });
      setItem(index, { wbs_code: code });
      setWbsDraft(null);
      setWbsRefreshKey((key) => key + 1);
      toast(`Main WBS ${code} created`);
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setBusy(false);
    }
  };

  /** Excel → parse preview → fills the editable table (works for create AND edit). */
  const parseFile = async (file) => {
    if (!file) return;
    if (!modal?.subproject_id) {
      const message = 'Select a project and tower before uploading the budget.';
      setModal((current) => current ? { ...current, file, fileError: message, fileNote: '' } : current);
      toast(message, 'err');
      return;
    }
    setModal((current) => current ? { ...current, fileError: '', fileNote: '' } : current);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('subproject_id', String(modal.subproject_id));
      const d = await api('/budgets/parse', { method: 'POST', formData: fd });
      setModal((m) => ({
        ...m, file, items: d.items.map((it) => ({ ...emptyItem(), ...it, wbs_code: it.wbs_code || '' })),
        fileNote: `Loaded ${d.count} rows from ${file.name} — review below, then save.`, fileError: '',
      }));
      toast(`Parsed ${d.count} budget rows from Excel`);
    } catch (e) {
      const details = Object.values(e?.errors || {}).flat().filter(Boolean);
      const message = details.length ? details.join(' ') : errMsg(e);
      setModal((m) => m ? { ...m, file, fileNote: '', fileError: message } : m);
      toast(message, 'err');
    } finally { setBusy(false); }
  };

  const save = async () => {
    if (savingRef.current) return;
    const items = modal.items.filter((it) => it.budget_head || it.wbs_code).map((it) => ({ ...it, wbs_code: codeOf(it) }));
    const seenHeads = new Set();
    for (const it of items) {
      const key = String(it.budget_head || '').trim().toLowerCase();
      if (!key) continue;
      if (seenHeads.has(key)) {
        toast(`Budget head "${it.budget_head}" cannot be repeated in the same budget.`, 'err');
        return;
      }
      seenHeads.add(key);
    }
    savingRef.current = true;
    setBusy(true);
    try {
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
    const previous = budgets.find((other) =>
      Number(other.id) !== Number(b.id)
      && Number(other.subproject_id) === Number(b.subproject_id)
      && other.status === 'validated',
    );
    if (status === 'validated' && previous
      && !(await confirmAction(`This will make "${b.title}" the active budget for this tower. "${previous.title}" will be retained as history. Continue?`, { confirmText: 'Activate budget' }))) {
      return;
    }
    try {
      await apiPatch(`/budgets/${b.id}/status`, { status });
      toast(status === 'validated'
        ? previous ? 'Budget activated; previous version retained in history.' : 'Budget validated ✓'
        : 'Moved back to draft; previous version restored if available.');
      await load();
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const del = async (b) => {
    if (!(await confirmAction('Delete this budget?', { confirmText: 'Delete', danger: true }))) return;
    try { await apiDelete(`/budgets/${b.id}`); toast('Deleted'); await load(); } catch (e) { toast(errMsg(e), 'err'); }
  };

  const openDetail = async (b) => {
    try { setDetail(await apiGet(`/budgets/${b.id}`)); } catch (e) { toast(errMsg(e), 'err'); }
  };

  const filtered = budgets;
  const lineAmount = (it) => Number(it.amount) || 0;
  const manualTotal = modal?.items?.reduce((s, it) => s + lineAmount(it), 0) || 0;
  const filledRows = modal?.items?.filter((it) => it.budget_head || it.wbs_code).length || 0;

  const content = (
    <>
      <div className="page-head">
        <div>{embedded ? <h3 className="card-title" style={{ margin: 0 }}>Budgets</h3> : <h1>Budgets</h1>}
        <span className="sub">{readOnly ? 'Combined budgets across all towers (read-only). Select a tower to create or edit.' : 'Create a new revision after validating the current budget. Validation activates the new version and retains the previous one in history.'}</span></div>
        <div className="actions">
          <input className="input" style={{ width: 200 }} placeholder="Search budgets…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          {!embedded && <Link className="btn" href="/settings/wbs">Heads & WBS</Link>}
          {!readOnly && can('create') && <button className="btn primary" onClick={openCreate}>+ New Budget</button>}
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table className="tbl responsive-tbl">
            <thead>
              <tr>
                <th className="col-extra">#</th>
                <th>Project</th>
                <th className="col-extra">Sub Project</th>
                <th className="num">Budget Amount</th>
                <th className="num col-extra">Committed</th>
                <th className="num col-extra">Paid</th>
                <th className="col-extra">Status</th>
                <th className="col-extra">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((b, i) => {
                const open = rowExp.isOpen(b.id);
                const statusBadge = b.status === 'validated'
                  ? <span className="pill green" title="Active budget"><IcCheckCircle /> Active</span>
                  : b.status === 'superseded'
                    ? <span className="pill" title="Historical budget">Superseded</span>
                    : <span className="pill amber" title="Draft budget"><IcAlert /> Draft</span>;
                const actions = (
                  <div className="flex" style={{ gap: 5, flexWrap: 'wrap' }}>
                    <button className="btn xs icon-action" aria-label="View budget" title="View budget details" onClick={() => openDetail(b)}><IcEye /></button>
                    {!readOnly && can('edit') && b.status === 'draft' && <button className="btn xs icon-action" aria-label="Edit budget" title="Edit budget" onClick={() => openEdit(b)}><IcEdit /></button>}
                    {!readOnly && can('validate') && b.status === 'draft' && <button className="btn xs green icon-action" aria-label="Validate budget" title="Validate budget" onClick={() => setStatus(b, 'validated')}><IcCheckCircle /></button>}
                    {!readOnly && can('validate') && b.status === 'validated' && <button className="btn xs icon-action" aria-label="Move budget to draft" title="Move back to draft" onClick={() => setStatus(b, 'draft')}><IcUndo /></button>}
                    {!readOnly && can('delete') && b.status === 'draft' && <button className="btn xs danger icon-action" aria-label="Delete budget" title="Delete budget" onClick={() => del(b)}><IcTrash /></button>}
                  </div>
                );
                return (
                  <Fragment key={b.id}>
                    <tr className={open ? 'row-expanded' : undefined}>
                      <td className="muted col-extra">{(page - 1) * (meta?.per_page || 50) + i + 1}</td>
                      <td>
                        <div className="row-primary-cell">
                          <RowToggle open={open} onClick={() => rowExp.toggle(b.id)} label={b.project?.name || 'budget'} />
                          <div className="row-primary-link">
                            <EntityDetailsLink entity="project" className="hl-link" href={`/projects/${b.project?.id}`}>{b.project?.name}</EntityDetailsLink>
                            {b.subproject?.name && <div className="muted" style={{ fontSize: 11 }}>{b.subproject.name}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="col-extra">{b.subproject?.id ? <EntityDetailsLink entity="subproject" className="hl-link" href={`/subprojects/${b.subproject.id}`}>{b.subproject.name}</EntityDetailsLink> : '—'}</td>
                      <td className="num strong">{inr(b.total_amount)}<div className="muted" style={{ fontSize: 11, fontWeight: 400 }}>{b.items_count} items</div></td>
                      <td className="num col-extra">{inr(b.committed_amount)}</td>
                      <td className="num col-extra">{inr(b.paid_amount)}</td>
                      <td className="col-extra">{statusBadge}</td>
                      <td className="col-extra">{actions}</td>
                    </tr>
                    {open && (
                      <tr className="row-detail">
                        <td colSpan={8}>
                          <div className="row-detail-grid">
                            <div className="row-detail-item"><span>Sub Project</span><b>{b.subproject?.id ? <EntityDetailsLink entity="subproject" className="hl-link" href={`/subprojects/${b.subproject.id}`}>{b.subproject.name}</EntityDetailsLink> : '—'}</b></div>
                            <div className="row-detail-item"><span>Status</span><span>{statusBadge}</span></div>
                            <div className="row-detail-item"><span>Committed</span><b>{inr(b.committed_amount)}</b></div>
                            <div className="row-detail-item"><span>Paid</span><b>{inr(b.paid_amount)}</b></div>
                            <div className="row-detail-item span-2"><span>Actions</span>{actions}</div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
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
              <SearchableSelect className="input" disabled={!!modal.id || !!defaultProjectId} value={modal.project_id} onChange={(e) => setModal({ ...modal, project_id: e.target.value, subproject_id: '' })}>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </SearchableSelect>
            </div>
            <div className="field"><label>Sub Project (Tower) *</label>
              <SearchableSelect className="input" disabled={!!modal.id || !!defaultSubprojectId} value={modal.subproject_id} onChange={(e) => setModal({ ...modal, subproject_id: e.target.value })}>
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
              <div className="hint">Header row: Budget Head | WBS | Amount | Type.</div>
              {modal.fileNote && <div className="pill green" style={{ marginTop: 8 }}>✓ {modal.fileNote}</div>}
              {modal.fileError && <div className="wbs-validation-error" role="alert" style={{ marginTop: 8 }}>{modal.fileError}</div>}
            </div>
          )}

          {modal.mode === 'manual' && (
            <>
              <div className="table-wrap card" style={{ boxShadow: 'none', maxHeight: 340, overflowY: 'auto' }}>
                <table className="tbl">
                  <thead><tr><th>Budget Head</th><th>WBS</th><th className="num">Amount</th><th>Type</th><th></th></tr></thead>
                  <tbody>
                    {modal.items.map((it, i) => {
                      const rowWbsOptions = wbsOptionsForHead(it.budget_head);
                      const rowCode = codeOf(it);
                      const hasRowHead = !it.budget_head || allowedBudgetHeads.some((h) => h.label === it.budget_head);
                      const rowHeadOptions = hasRowHead ? allowedBudgetHeads : [...allowedBudgetHeads, { id: `legacy-${it.budget_head}`, label: it.budget_head }];
                      return (
                        <tr key={i}>
                          <td>
                            <SearchableSelect
                              className="input sm"
                              style={{ minWidth: 190 }}
                              value={it.budget_head || ''}
                              onChange={(e) => {
                                const nextHead = e.target.value;
                                const nextOptions = wbsOptionsForHead(nextHead);
                                const autoTopObj = nextOptions.find((c) => c.depth === 0) || nextOptions[0] || null;
                                const patch = { budget_head: nextHead, wbs_code: autoTopObj?.code || '' };
                                if (wbsDraft?.index === i) setWbsDraft(null);
                                setItem(i, patch);
                              }}
                            >
                              <option value="">{allowedBudgetHeads.length ? '— Select head —' : 'No heads assigned'}</option>
                              {rowHeadOptions.map((h) => {
                                const headKey = String(h.label || '').trim().toLowerCase();
                                const takenIdx = modal.items.findIndex(
                                  (other, otherIdx) => otherIdx !== i && String(other.budget_head || '').trim().toLowerCase() === headKey,
                                );
                                const label = takenIdx >= 0 ? `${h.label} (used in row ${takenIdx + 1})` : h.label;
                                return <option key={h.id} value={h.label} disabled={takenIdx >= 0}>{label}</option>;
                              })}
                            </SearchableSelect>
                          </td>
                          <td>
                            {wbsDraft?.index === i ? (
                              <div className="flex" style={{ gap: 4 }}>
                                <input className="input sm mono" style={{ minWidth: 145 }} autoFocus
                                  aria-label="New main WBS code" placeholder="Enter main WBS code"
                                  value={wbsDraft.code} disabled={busy}
                                  onChange={(e) => setWbsDraft({ ...wbsDraft, code: e.target.value })} />
                                <button type="button" className="btn xs" disabled={busy || !wbsDraft.code.trim()}
                                  onClick={() => createMainWbs(i)}>{busy ? '…' : 'Create'}</button>
                                <button type="button" className="btn xs" disabled={busy} onClick={() => setWbsDraft(null)}>Cancel</button>
                              </div>
                            ) : rowCode ? (
                              <input className="input sm mono" style={{ minWidth: 165 }} value={rowCode} readOnly
                                title="Budget lines use only the main WBS code" />
                            ) : (
                              <button type="button" className="btn xs" disabled={!it.budget_head || !modal.subproject_id || busy}
                                onClick={() => setWbsDraft({ index: i, code: '' })}>
                                Create main WBS
                              </button>
                            )}
                          </td>
                        <td className="num"><input className="input sm" type="number" min="0" step="0.01" value={it.amount} onChange={(e) => setItem(i, { amount: e.target.value })} /></td>
                        <td>
                          <select className="input sm" aria-label="Budget type" value={it.type || ''} onChange={(e) => setItem(i, { type: e.target.value })}>
                            <option value="">— Select type —</option>
                            {['Building', 'Development', 'Technical'].map((type) => <option key={type} value={type}>{type}</option>)}
                          </select>
                        </td>
                        <td><button type="button" className="btn xs danger icon-action" aria-label="Remove budget row" title="Remove row" onClick={() => removeItem(i)}><IcX /></button></td>
                      </tr>
                    );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex-between mt14" style={{ flexWrap: 'wrap', gap: 8 }}>
                <button type="button" className="btn sm icon-action"
                  disabled={allowedBudgetHeads.length > 0 && modal.items.length >= allowedBudgetHeads.length}
                  title={allowedBudgetHeads.length > 0 && modal.items.length >= allowedBudgetHeads.length ? 'All assigned budget heads are already added' : 'Add budget line'}
                  aria-label="Add budget line"
                  onClick={addItem}><IcPlus /></button>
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
              ? <span className="pill green"><IcCheckCircle /> Active</span>
              : detail.status === 'superseded'
                ? <span className="pill">Superseded</span>
                : <span className="pill amber"><IcAlert /> Draft</span>}</div>
            <div><span className="muted">Created: </span>{fmtDate(detail.created_at)}</div>
          </div>
          <div className="table-wrap card" style={{ boxShadow: 'none', maxHeight: 480, overflowY: 'auto' }}>
            <table className="tbl">
              <thead><tr><th>Sr</th><th>Budget Head</th><th>WBS</th><th className="num">Amount</th><th>Type</th></tr></thead>
              <tbody>
                {detail.items?.map((it) => (
                  <tr key={it.id}>
                    <td className="muted">{it.sr_no}</td>
                    <td className="strong">{it.budget_head || '—'}</td>
                    <td className="mono">{it.wbs_code || '—'}</td>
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
    </>
  );

  return embedded ? content : <AppShell title="Budget" crumbs={<><b>Home</b> • Budget</>}>{content}</AppShell>;
}
