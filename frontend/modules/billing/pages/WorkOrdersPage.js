'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import EntityDetailsLink from '@/components/EntityDetailsLink';
import Modal from '@/components/Modal';
import { api, apiGet, apiPost, apiPut, apiPatch, apiDelete } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { inr, fmtDate } from '@/lib/format';
import AddableSelect from '@/components/AddableSelect';
import { useOptions } from '@/lib/options';
import { useWbsCodes } from '@/lib/wbs';
import { confirmAction } from '@/lib/sweet-alert';
import { IcCheckCircle, IcDownload, IcEdit, IcPlus, IcTrash, IcUpload, IcX } from '@/components/Icons';

const emptyItem = () => ({ wbs_code: '', description: '', unit: '', quantity: 0, rate: 0, retention_percent: 0, gst_percent: 18 });
const CAT_TYPES = { material: 'Material', labour: 'Labour', material_labour: 'Material + Labour' };
const normalizeWbs = (code) => String(code || '').trim().replace(/\s+/g, '').toUpperCase();
const matchingBudgetHead = (wbsCode, heads) => {
  const code = normalizeWbs(wbsCode);
  return heads
    .map((head) => normalizeWbs(head.wbs_code))
    .filter((head) => head && code.startsWith(`${head}.`) && code.length > head.length + 1)
    .sort((left, right) => right.length - left.length)[0] || '';
};

export default function WorkOrdersPage({ embedded = false, defaultProjectId = '', defaultSubprojectId = '', readOnly = false } = {}) {
  const { user } = useAuth();
  const toast = useToast();
  const options = useOptions();
  const [orders, setOrders] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [vendors, setVendors] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [projects, setProjects] = useState([]);
  const [subs, setSubs] = useState([]);
  const [budgetWbsCodes, setBudgetWbsCodes] = useState([]);
  const [budgetWbsSummary, setBudgetWbsSummary] = useState([]);
  const [budgetWbsLoading, setBudgetWbsLoading] = useState(false);
  const [budgetWbsError, setBudgetWbsError] = useState('');
  const [modal, setModal] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const savingRef = useRef(false);

  const subCodes = useWbsCodes(modal?.subproject_id).filter((c) => c.depth > 0);

  const can = (a) => hasPerm(user, 'work_orders', a);
  const isVendor = user?.user_type === 'vendor';

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (defaultProjectId) params.set('project_id', String(defaultProjectId));
      if (defaultSubprojectId) params.set('subproject_id', String(defaultSubprojectId));
      if (search) params.set('search', search);
      if (statusFilter) params.set('status', statusFilter);
      const result = await apiGet(`/work-orders?${params}`);
      setOrders(result.data || []);
      setMeta(result);
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [page, search, statusFilter, defaultProjectId, defaultSubprojectId, toast]);

  useEffect(() => { load(); }, [load]);

  const loadFormOptions = async () => {
    const [vendorResult, companyResult, projectResult] = await Promise.all([
      apiGet('/vendors?page=1&per_page=100'),
      apiGet('/billing-companies?page=1&per_page=100'),
      apiGet('/projects?page=1&per_page=100'),
    ]);
    setVendors(vendorResult.data || []);
    setCompanies(companyResult.data || []);
    setProjects(projectResult.data || []);
    return {
      vendors: vendorResult.data || [],
      companies: companyResult.data || [],
      projects: projectResult.data || [],
    };
  };

  useEffect(() => {
    let active = true;
    if (!modal?.project_id) {
      setSubs([]);
      return () => { active = false; };
    }

    setSubs([]);
    apiGet(`/subprojects?project_id=${modal.project_id}&page=1&per_page=100`)
      .then((result) => { if (active) setSubs(result.data || []); })
      .catch((error) => { if (active) toast(errMsg(error), 'err'); });
    return () => { active = false; };
  }, [modal?.project_id, toast]);

  useEffect(() => {
    let active = true;
    if (!modal?.project_id || !modal?.subproject_id) {
      setBudgetWbsCodes([]);
      setBudgetWbsSummary([]);
      setBudgetWbsLoading(false);
      setBudgetWbsError('');
      return () => { active = false; };
    }

    setBudgetWbsCodes([]);
    setBudgetWbsSummary([]);
    setBudgetWbsError('');
    setBudgetWbsLoading(true);
    const params = new URLSearchParams({
      project_id: String(modal.project_id),
      subproject_id: String(modal.subproject_id),
    });
    if (modal.id) params.set('work_order_id', String(modal.id));
    apiGet(`/work-orders/budget-wbs?${params.toString()}`)
      .then((data) => {
        if (!active) return;
        setBudgetWbsCodes((data.codes || []).filter((code) => normalizeWbs(code)));
        setBudgetWbsSummary(data.summary || []);
      })
      .catch((error) => { if (active) setBudgetWbsError(errMsg(error)); })
      .finally(() => { if (active) setBudgetWbsLoading(false); });
    return () => { active = false; };
  }, [modal?.project_id, modal?.subproject_id, modal?.id]);

  const openCreate = async () => {
    let formOptions;
    try { formOptions = await loadFormOptions(); } catch (e) { toast(errMsg(e), 'err'); return; }
    const p0 = (defaultProjectId && formOptions.projects.find((p) => String(p.id) === String(defaultProjectId))) || formOptions.projects[0];
    setModal({
      mode: 'manual',
      project_id: p0?.id || '', subproject_id: defaultSubprojectId ? Number(defaultSubprojectId) : '', billing_company_id: formOptions.companies[0]?.id || '', vendor_id: formOptions.vendors[0]?.id || '',
      category: 'contractor', category_type: 'material_labour', reference_number: '',
      order_date: new Date().toISOString().slice(0, 10), expected_date: '',
      min_billing_limit: 0, billing_cycle: 'Monthly', payment_duration: '45 days',
      file: null, fileNote: '', fileError: '', items: [{ ...emptyItem() }],
    });
  };

  const openEdit = async (row) => {
    let wo = row;
    try {
      [wo] = await Promise.all([apiGet(`/work-orders/${row.id}`), loadFormOptions()]);
    } catch (e) { toast(errMsg(e), 'err'); return; }
    setModal({
      id: wo.id, mode: 'manual', order_number: wo.order_number,
      project_id: wo.project_id, subproject_id: wo.subproject_id || '',
      billing_company_id: wo.billing_company_id || '', vendor_id: wo.vendor_id || '',
      category: wo.category || 'contractor', category_type: wo.category_type || 'material_labour',
      reference_number: wo.reference_number || '',
      order_date: (wo.order_date || '').slice(0, 10), expected_date: (wo.expected_date || '').slice(0, 10),
      min_billing_limit: wo.min_billing_limit ?? 0, billing_cycle: wo.billing_cycle || 'Monthly',
      payment_duration: wo.payment_duration || '45 days',
      file: null, fileNote: '', fileError: '',
      items: (wo.items || []).map((it) => ({
        wbs_code: it.wbs_code || '', description: it.description || '', unit: it.unit || '',
        quantity: Number(it.quantity) || 0, rate: Number(it.rate) || 0,
        retention_percent: Number(it.retention_percent) || 0, gst_percent: Number(it.gst_percent) || 0,
      })),
    });
  };

  const setItem = (i, patch) => {
    const items = modal.items.map((it, idx) => (idx === i ? { ...it, ...patch } : it));
    setModal({ ...modal, items });
  };
  /** A code from Settings → Heads & WBS also fills in an empty description. */
  const fillDescription = (i) => {
    const known = subCodes.find((c) => c.code === modal.items[i].wbs_code);
    if (known && !modal.items[i].description) setItem(i, { description: known.description || '' });
  };
  const addItem = () => setModal({ ...modal, items: [...modal.items, { ...emptyItem() }] });
  const removeItem = (i) => setModal({ ...modal, items: modal.items.filter((_, idx) => idx !== i) });

  const parseBoq = async (file) => {
    if (!file) return;
    if (!modal.project_id || !modal.subproject_id) {
      const message = 'Select a project and subproject before uploading the BOQ.';
      setModal((current) => current ? ({ ...current, fileError: message, fileNote: '' }) : current);
      toast(message, 'err');
      return;
    }
    setModal((current) => current ? ({ ...current, fileError: '', fileNote: '' }) : current);
    setBusy(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      fd.append('project_id', modal.project_id);
      fd.append('subproject_id', modal.subproject_id);
      const d = await api('/work-orders/import-boq', { method: 'POST', formData: fd });
      setModal((m) => m ? ({ ...m, file, items: d.items, fileNote: `Loaded ${d.count} BOQ rows from ${file.name} — review below, then save.`, fileError: '' }) : m);
      toast(`Imported ${d.count} BOQ rows from Excel`);
    } catch (e) {
      const details = Object.values(e?.errors || {}).flat().filter(Boolean);
      const message = details.length ? details.join(' ') : errMsg(e);
      setModal((m) => m ? ({ ...m, file, fileNote: '', fileError: message }) : m);
      toast(message, 'err');
    } finally { setBusy(false); }
  };

  const save = async () => {
    if (!modal.project_id || !modal.subproject_id) { toast('Select a project and subproject first.', 'err'); return; }
    if (budgetWbsLoading) { toast('Wait while budget WBS codes are checked.', 'err'); return; }
    if (budgetWbsError) { toast(`Could not verify budget WBS codes: ${budgetWbsError}`, 'err'); return; }
    const items = modal.items.filter((it) => it.description);
    if (items.length === 0) { toast('Add at least one BOQ line', 'err'); return; }
    if (budgetWbsCodes.length > 0) {
      const unmatchedIndex = items.findIndex((item) => {
        const code = normalizeWbs(item.wbs_code);
        if (!code) return false;
        return !budgetWbsCodes.some((budgetCode) => {
          const head = normalizeWbs(budgetCode);
          return head && code.startsWith(`${head}.`) && code.length > head.length + 1;
        });
      });
      if (unmatchedIndex !== -1) { toast(`Row ${unmatchedIndex + 1}: WBS ${items[unmatchedIndex].wbs_code} does not match a budget WBS for this subproject.`, 'err'); return; }
    }
    if (savingRef.current) return;
    savingRef.current = true;
    setBusy(true);
    try {
      const payload = { ...modal, items }; delete payload.file; delete payload.fileNote; delete payload.fileError;
      if (modal.id) { await apiPut(`/work-orders/${modal.id}`, payload); toast('Work order updated'); }
      else { await apiPost('/work-orders', payload); toast('Work order created'); }
      setModal(null); await load();
    } catch (e) { toast(errMsg(e), 'err'); } finally { savingRef.current = false; setBusy(false); }
  };

  const setStatus = async (wo, status) => {
    try { await apiPatch(`/work-orders/${wo.id}/status`, { status }); toast(status === 'validated' ? 'Work order validated ✓' : 'Moved to draft'); await load(); } catch (e) { toast(errMsg(e), 'err'); }
  };

  const del = async (wo) => {
    if (!(await confirmAction('Delete this work order and its BOQ?', { confirmText: 'Delete', danger: true }))) return;
    try { await apiDelete(`/work-orders/${wo.id}`); toast('Deleted'); await load(); } catch (e) { toast(errMsg(e), 'err'); }
  };

  // Auto calculations per line + WO rollup
  const calc = (it) => {
    const amount = (Number(it.quantity) || 0) * (Number(it.rate) || 0);
    return {
      amount,
      gst: (amount * (Number(it.gst_percent) || 0)) / 100,
      retention: (amount * (Number(it.retention_percent) || 0)) / 100,
    };
  };
  const totals = (modal?.items || []).reduce((acc, it) => {
    const c = calc(it);
    acc.basic += c.amount; acc.gst += c.gst; acc.retention += c.retention;
    if (it.description) acc.lines += 1;
    return acc;
  }, { basic: 0, gst: 0, retention: 0, lines: 0 });
  const unmatchedWbsRows = (modal?.items || []).flatMap((item, index) => {
    const code = normalizeWbs(item.wbs_code);
    if (!item.description || !code || budgetWbsCodes.length === 0) return [];
    const matches = budgetWbsCodes.some((budgetCode) => {
      const head = normalizeWbs(budgetCode);
      return head && code.startsWith(`${head}.`) && code.length > head.length + 1;
    });
    return matches ? [] : [{ row: index + 1, code: item.wbs_code }];
  });
  const budgetWbsPreview = budgetWbsSummary.flatMap((head) => {
    const headCode = normalizeWbs(head.wbs_code);
    const workOrderAmount = (modal?.items || []).reduce((total, item) => {
      if (!item.description || matchingBudgetHead(item.wbs_code, budgetWbsSummary) !== headCode) return total;
      return total + calc(item).amount;
    }, 0);
    if (workOrderAmount <= 0) return [];
    const budgetAmount = Number(head.budget_amount) || 0;
    const committedAmount = Number(head.committed_amount) || 0;
    const totalAmount = committedAmount + workOrderAmount;
    const balanceAmount = budgetAmount - totalAmount;
    return [{
      ...head,
      work_order_amount: workOrderAmount,
      total_amount: totalAmount,
      balance_amount: balanceAmount,
      within_budget: totalAmount <= budgetAmount + 0.0001,
    }];
  });
  const hasBudgetWbsOverrun = budgetWbsPreview.some((head) => !head.within_budget);

  const content = (
    <>
      <div className="page-head">
        <div>{embedded ? <h3 className="card-title" style={{ margin: 0 }}>Work Orders</h3> : <h1>Work Orders</h1>}
        <span className="sub">{readOnly ? 'Combined work orders across all towers (read-only). Select a tower to create or edit.' : (isVendor ? 'Your assigned work orders — raise abstracts against them' : 'BOQ-based work orders for contractors and consultants')}</span></div>
        <div className="actions">
          <input className="input" style={{ width: 220 }} placeholder="Search order no. / vendor…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <SearchableSelect className="input" style={{ width: 130 }} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="">All status</option><option value="validated">{isVendor ? 'Approved' : 'Validated'}</option><option value="closed">Closed</option>{!isVendor && <option value="draft">Draft</option>}
          </SearchableSelect>
          {!embedded && <Link className="btn" href="/settings/wbs?tab=wbs">Heads & WBS</Link>}
          {!readOnly && can('create') && <button className="btn primary" onClick={openCreate}>+ Add Order</button>}
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Order Number</th><th>Project</th><th>Sub Project</th><th>Vendor</th><th>Order Date</th><th>Expected</th><th className="num">Total Amount</th><th>Type</th><th>Status</th><th style={{ width: 140 }}></th></tr></thead>
            <tbody>
              {orders.map((w) => (
                <tr key={w.id}>
                  <td className="strong mono" style={{ fontSize: 12.5 }}><Link className="hl-link mono" href={`/work-orders/${w.id}`} title="Open work order details">{w.order_number}</Link></td>
                  <td><EntityDetailsLink entity="project" className="hl-link" href={`/projects/${w.project?.id}`}>{w.project?.name}</EntityDetailsLink></td>
                  <td>{w.subproject?.id ? <EntityDetailsLink entity="subproject" className="hl-link" href={`/subprojects/${w.subproject.id}`}>{w.subproject.name}</EntityDetailsLink> : '—'}</td>
                  <td>{w.vendor?.name}</td>
                  <td>{fmtDate(w.order_date)}</td>
                  <td>{fmtDate(w.expected_date)}</td>
                  <td className="num strong">{inr(w.total_amount)}</td>
                  <td><span className="pill gray">{CAT_TYPES[w.category_type]}</span></td>
                  <td>{w.status === 'validated' ? <span className="pill green">{isVendor ? 'Approved' : 'Validated'}</span> : w.status === 'closed' ? <span className="pill gray">Closed</span> : <span className="pill amber">Draft</span>}</td>
                  <td>
                    <div className="flex" style={{ gap: 5 }}>
                      <button className="btn xs icon-action" aria-label="Download work order PDF" title="Print / download PDF" onClick={() => window.open(`/work-orders/${w.id}?print=1`, '_blank')}><IcDownload /></button>
                      {!readOnly && !isVendor && can('edit') && <button className="btn xs icon-action" aria-label="Edit work order" title="Edit work order" onClick={() => openEdit(w)}><IcEdit /></button>}
                      {!readOnly && !isVendor && can('validate') && w.status === 'draft' && <button className="btn xs green icon-action" aria-label="Validate work order" title="Validate work order" onClick={() => setStatus(w, 'validated')}><IcCheckCircle /></button>}
                      {!readOnly && !isVendor && can('delete') && <button className="btn xs danger icon-action" aria-label="Delete work order" title="Delete work order" onClick={() => del(w)}><IcTrash /></button>}
                    </div>
                  </td>
                </tr>
              ))}
              {orders.length === 0 && <tr><td colSpan={10}><div className="empty"><div className="big">📋</div>No work orders found</div></td></tr>}
            </tbody>
          </table>
        </div>
        <PaginationControls meta={meta} itemCount={orders.length} onPageChange={setPage} />
      </div>

      {modal && (
        <Modal size="xl" title={modal.id ? `Edit Work Order — ${modal.order_number || ''}` : 'New Work Order'} onClose={() => setModal(null)}
          footer={<><button className="btn" onClick={() => setModal(null)}>Cancel</button><button className="btn primary" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : modal.id ? 'Save Changes' : 'Create Work Order'}</button></>}>
          <div className="form-grid" style={{ marginBottom: 16 }}>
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
            <div className="field"><label>Billing Company</label>
              <SearchableSelect className="input" value={modal.billing_company_id} onChange={(e) => setModal({ ...modal, billing_company_id: e.target.value })}>
                {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </SearchableSelect>
            </div>
            <div className="field"><label>Vendor *</label>
              <SearchableSelect className="input" value={modal.vendor_id} onChange={(e) => setModal({ ...modal, vendor_id: e.target.value })}>
                {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </SearchableSelect>
            </div>
            <div className="field"><label>Category</label>
              <SearchableSelect className="input" value={modal.category} onChange={(e) => setModal({ ...modal, category: e.target.value })}>
                <option value="contractor">Contractor</option><option value="consultant">Consultant</option>
              </SearchableSelect>
            </div>
            <div className="field"><label>Category Type</label>
              <SearchableSelect className="input" value={modal.category_type} onChange={(e) => setModal({ ...modal, category_type: e.target.value })}>
                <option value="material">Material</option><option value="labour">Labour</option><option value="material_labour">Material + Labour</option>
              </SearchableSelect>
            </div>
            <div className="field"><label>Reference Number</label><input className="input" value={modal.reference_number} onChange={(e) => setModal({ ...modal, reference_number: e.target.value })} /></div>
            <div className="field"><label>Order Date *</label><input className="input" type="date" value={modal.order_date} onChange={(e) => setModal({ ...modal, order_date: e.target.value })} /></div>
            <div className="field"><label>Expected Date</label><input className="input" type="date" value={modal.expected_date} onChange={(e) => setModal({ ...modal, expected_date: e.target.value })} /></div>
            <div className="field"><label>Minimum Billing Limit (₹)</label><input className="input" type="number" value={modal.min_billing_limit} onChange={(e) => setModal({ ...modal, min_billing_limit: e.target.value })} /></div>
            <div className="field"><label>Billing Cycle</label>
              <SearchableSelect className="input" value={modal.billing_cycle} onChange={(e) => setModal({ ...modal, billing_cycle: e.target.value })}>
                <option>Monthly</option><option>Fortnightly</option><option>Quarterly</option><option>On Completion</option>
              </SearchableSelect>
            </div>
            <div className="field"><label>Payment Duration</label>
              <SearchableSelect className="input" value={modal.payment_duration} onChange={(e) => setModal({ ...modal, payment_duration: e.target.value })}>
                <option>15 days</option><option>30 days</option><option>45 days</option><option>60 days</option><option>90 days</option>
              </SearchableSelect>
            </div>
          </div>

            {modal.subproject_id && (budgetWbsLoading || budgetWbsError || budgetWbsPreview.length > 0) && (
              <div className="card mb14">
                <div className="card-pad" style={{ paddingBottom: 6 }}>
                  <div className="flex-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <h3 className="card-title">Budget WBS Amount Preview</h3>
                    {!budgetWbsLoading && !budgetWbsError && budgetWbsPreview.length > 0 && (
                      <span className={`pill ${hasBudgetWbsOverrun ? 'red' : 'green'}`}>
                        {hasBudgetWbsOverrun ? 'Over budget — adjust BOQ before validation' : 'Within budget'}
                      </span>
                    )}
                  </div>
                  <div className="card-sub">Amounts update as you edit the BOQ. Validated orders and recorded usage on closed orders count toward commitments.</div>
                </div>
                {budgetWbsLoading ? (
                  <div className="card-pad muted"><span className="spinner" /> Checking budget allocations…</div>
                ) : budgetWbsError ? (
                  <div className="card-pad wbs-validation-error" role="alert">Could not load budget amounts: {budgetWbsError}</div>
                ) : budgetWbsPreview.length > 0 ? (
                  <div className="table-wrap">
                    <table className="tbl">
                      <thead>
                        <tr>
                          <th>Budget WBS Head</th>
                          <th className="num">Budget</th>
                          <th className="num">Already Committed</th>
                          <th className="num">This Work Order</th>
                          <th className="num">Remaining / Over</th>
                        </tr>
                      </thead>
                      <tbody>
                        {budgetWbsPreview.map((head) => (
                          <tr key={head.wbs_code}>
                            <td className="mono strong">{head.wbs_code}</td>
                            <td className="num">{inr(head.budget_amount)}</td>
                            <td className="num">{inr(head.committed_amount)}</td>
                            <td className="num">{inr(head.work_order_amount)}</td>
                            <td className={`num strong ${head.within_budget ? '' : 'wbs-validation-error'}`}>
                              {head.balance_amount >= 0
                                ? `${inr(head.balance_amount)} remaining`
                                : `Exceeded by ${inr(Math.abs(head.balance_amount))}`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : null}
              </div>
            )}

          <div className="flex-between" style={{ marginBottom: 8, flexWrap: 'wrap', gap: 8 }}>
            <div>
              <b>BOQ / Items</b> <span className="muted" style={{ fontSize: 12 }}>— choose how to enter the BOQ</span>
            </div>
            <div className="flex" style={{ gap: 8 }}>
              <div className="seg">
                <button type="button" disabled={busy} className={modal.mode === 'manual' ? 'on' : ''} onClick={() => setModal({ ...modal, mode: 'manual' })}>Manual entry</button>
                <button type="button" disabled={busy} className={modal.mode === 'excel' ? 'on' : ''} onClick={() => setModal({ ...modal, mode: 'excel' })}>Excel upload</button>
              </div>
              {modal.mode === 'excel' && (
                <>
                  <button type="button" className="btn sm icon-action" disabled={busy} aria-label="Choose work order Excel file" title="Choose work order Excel file" onClick={() => fileRef.current?.click()}><IcUpload /></button>
                  <a className="btn sm icon-action" href="/samples/sample-workorder-boq.xlsx" download aria-label="Download sample BOQ Excel" title="Download sample BOQ Excel"><IcDownload /></a>
                  <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.txt" style={{ display: 'none' }}
                    onChange={(e) => { parseBoq(e.target.files[0]); e.target.value = ''; }} />
                </>
              )}
            </div>
          </div>
          {modal.subproject_id && (
            <div className={`hint ${budgetWbsError || unmatchedWbsRows.length ? 'wbs-validation-error' : ''}`} style={{ marginBottom: 10 }}>
              {budgetWbsLoading
                ? 'Checking budget WBS codes…'
                : budgetWbsError
                  ? `Could not verify budget WBS codes: ${budgetWbsError}`
                  : budgetWbsCodes.length === 0
                    ? 'No budget WBS codes were found for this subproject.'
                    : unmatchedWbsRows.length
                      ? `WBS codes must be sub-codes of this subproject’s budget. Unmatched: ${unmatchedWbsRows.map(({ row, code }) => `row ${row}: ${code}`).join(', ')}`
                      : 'WBS codes are checked against this subproject’s budget.'}
            </div>
          )}

          {modal.mode === 'excel' && (
            <div className="card card-pad" style={{ borderStyle: 'dashed', textAlign: 'center', boxShadow: 'none', cursor: 'pointer', marginBottom: 12, padding: 14 }}
              onClick={() => fileRef.current?.click()}>
              <div style={{ fontSize: 24 }}>📄</div>
              <div className="strong" style={{ marginTop: 2 }}>{modal.file ? modal.file.name : 'Click to choose .xlsx / .xls / .csv'}</div>
              <div className="hint">Header row: WBS | Description | Unit | Quantity | Rates | Retention % | GST %.</div>
              {modal.fileNote && <div className="pill green" style={{ marginTop: 8 }}>✓ {modal.fileNote}</div>}
              {modal.fileError && <div className="wbs-validation-error" role="alert" style={{ marginTop: 8 }}>{modal.fileError}</div>}
            </div>
          )}

          {modal.mode === 'manual' && (
            <>
              <datalist id="sub-codes">{subCodes.map((c) => <option key={c.id} value={c.code}>{c.description}</option>)}</datalist>
              <div className="table-wrap card" style={{ boxShadow: 'none', maxHeight: 320, overflowY: 'auto' }}>
                <table className="tbl">
                  <thead><tr><th style={{ width: 170 }}>WBS</th><th>Description</th><th style={{ width: 125 }}>Unit</th><th style={{ width: 85 }}>Qty</th><th style={{ width: 95 }}>Rate</th><th style={{ width: 125 }}>Retention %</th><th style={{ width: 125 }}>GST %</th><th className="num">Amount</th><th></th></tr></thead>
                  <tbody>
                    {modal.items.map((it, i) => {
                      const c = calc(it);
                      return (
                        <tr key={i}>
                          <td><input className="input sm" list="sub-codes" value={it.wbs_code || ''} onChange={(e) => setItem(i, { wbs_code: e.target.value })} onBlur={() => fillDescription(i)} placeholder="PL-Bldg-1" /></td>
                          <td><input className="input sm" value={it.description} onChange={(e) => setItem(i, { description: e.target.value })} placeholder="Description of work" /></td>
                          <td>
                            <AddableSelect size="sm" value={it.unit || ''} valueKey="label" options={options.unit}
                              addType="unit" addTitle="Add unit" placeholder="—"
                              onChange={(v) => setItem(i, { unit: v })} />
                          </td>
                          <td><input className="input sm" type="number" value={it.quantity} onChange={(e) => setItem(i, { quantity: e.target.value })} /></td>
                          <td><input className="input sm" type="number" value={it.rate} onChange={(e) => setItem(i, { rate: e.target.value })} /></td>
                          <td>
                            <AddableSelect size="sm" value={it.retention_percent} valueKey="value" options={options.retention_rate}
                              addType="retention_rate" addKind="percent" addTitle="Add retention %" placeholder="—"
                              onChange={(v) => setItem(i, { retention_percent: v === '' ? 0 : Number(v) })} />
                          </td>
                          <td>
                            <AddableSelect size="sm" value={it.gst_percent} valueKey="value" options={options.gst_rate}
                              addType="gst_rate" addKind="percent" addTitle="Add GST %" placeholder="—"
                              onChange={(v) => setItem(i, { gst_percent: v === '' ? 0 : Number(v) })} />
                          </td>
                          <td className="num">{inr(c.amount, false)}<div className="muted" style={{ fontSize: 10.5 }}>+GST {inr(c.gst, false)}</div></td>
                          <td><button type="button" className="btn xs danger icon-action" aria-label="Remove BOQ row" title="Remove BOQ row" onClick={() => removeItem(i)}><IcX /></button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <div className="flex-between mt8" style={{ flexWrap: 'wrap', gap: 8 }}>
                <button type="button" className="btn sm icon-action" aria-label="Add work order row" title="Add work order row" onClick={addItem}><IcPlus /></button>
                <div className="sum-strip">
                  <div><div className="k">Lines</div><div className="v">{totals.lines}</div></div>
                  <div><div className="k">Basic</div><div className="v">{inr(totals.basic)}</div></div>
                  <div><div className="k">GST</div><div className="v">{inr(totals.gst)}</div></div>
                  <div><div className="k">Retention</div><div className="v">−{inr(totals.retention)}</div></div>
                  <div><div className="k">BOQ Total</div><div className="v big">{inr(totals.basic)}</div></div>
                </div>
              </div>
            </>
          )}
        </Modal>
      )}
    </>
  );

  return embedded ? content : <AppShell title="Work Order" crumbs={<><b>Home</b> • Work Order • Work Order</>}>{content}</AppShell>;
}
