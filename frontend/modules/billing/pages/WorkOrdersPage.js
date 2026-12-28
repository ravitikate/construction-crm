'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { Fragment, useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import EntityDetailsLink from '@/components/EntityDetailsLink';
import Modal from '@/components/Modal';
import { useExpandableRows, RowToggle } from '@/components/DataTableControls';
import { api, apiGet, apiPost, apiPut, apiPatch, apiDelete } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { inr, fmtDate } from '@/lib/format';
import AddableSelect from '@/components/AddableSelect';
import { useOptions } from '@/lib/options';
import { useWbsCodes } from '@/lib/wbs';
import { confirmAction } from '@/lib/sweet-alert';
import { IcCheckCircle, IcDownload, IcEdit, IcPlus, IcTrash, IcUpload, IcX } from '@/components/Icons';

const emptyItem = () => ({ wbs_code: '', description: '', unit: '', quantity: 0, rate: 0, retention_percent: 0, gst_percent: 18, tds_percent: '' });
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
  const rowExp = useExpandableRows();
  const options = useOptions();
  const [orders, setOrders] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [vendors, setVendors] = useState([]);
  const [clients, setClients] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [projects, setProjects] = useState([]);
  const [subs, setSubs] = useState([]);
  const [budgetWbsCodes, setBudgetWbsCodes] = useState([]);
  const [budgetWbsSummary, setBudgetWbsSummary] = useState([]);
  const [budgetWbsLoading, setBudgetWbsLoading] = useState(false);
  const [budgetWbsError, setBudgetWbsError] = useState('');
  const [modal, setModal] = useState(null);
  const [wbsReloadKey, setWbsReloadKey] = useState(0);
  const [wbsCreateModal, setWbsCreateModal] = useState(null); // null | { parentCode, suffix, description, rowIndex, error }
  const [bcModal, setBcModal] = useState(null); // null | { name, client_id, gstin, error }
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const savingRef = useRef(false);

  const allWbsCodes = useWbsCodes(modal?.subproject_id, wbsReloadKey);
  const subCodes = allWbsCodes.filter((c) => c.depth > 0);
  const canCreateWbs = hasPerm(user, 'masters', 'manage') || hasPerm(user, 'permissions', 'manage');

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

  // Support deep-link /work-orders?edit=<id> from Work Order Detail page
  const editLinkHandled = useRef(false);
  useEffect(() => {
    if (embedded || editLinkHandled.current || typeof window === 'undefined') return;
    const editId = new URLSearchParams(window.location.search).get('edit');
    if (!editId) return;
    editLinkHandled.current = true;
    apiGet(`/work-orders/${editId}`)
      .then((wo) => {
        if (wo?.id && wo.status !== 'closed') openEdit(wo);
      })
      .catch((e) => toast(errMsg(e), 'err'));
  }, [embedded]); // eslint-disable-line react-hooks/exhaustive-deps

  const loadFormOptions = async () => {
    const [vendorResult, clientResult, companyResult, projectResult] = await Promise.all([
      apiGet('/vendors?page=1&per_page=100'),
      apiGet('/clients?page=1&per_page=100'),
      apiGet('/billing-companies?page=1&per_page=100'),
      apiGet('/projects?page=1&per_page=100'),
    ]);
    setVendors(vendorResult.data || []);
    setClients(clientResult.data || []);
    setCompanies(companyResult.data || []);
    setProjects(projectResult.data || []);
    return {
      vendors: vendorResult.data || [],
      clients: clientResult.data || [],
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
    const p0ClientId = p0?.client_id ? Number(p0.client_id) : '';
    const p0Company = p0ClientId
      ? formOptions.companies.find((c) => Number(c.client_id) === p0ClientId)
      : null;
    setModal({
      mode: 'manual',
      project_id: p0?.id || '', subproject_id: defaultSubprojectId ? Number(defaultSubprojectId) : '',
      client_id: p0ClientId, billing_company_id: p0Company?.id || '', vendor_id: formOptions.vendors[0]?.id || '',
      category: 'contractor', category_type: 'material_labour', reference_number: '',
      order_date: new Date().toISOString().slice(0, 10), expected_date: '',
      min_billing_limit: 0,
      billing_cycle: options.billing_cycle?.[0]?.label || '',
      payment_duration: options.payment_cycle?.[0]?.label || '',
      file: null, fileNote: '', fileError: '', items: [{ ...emptyItem() }],
    });
  };

  const openEdit = async (row) => {
    let wo = row;
    try {
      [wo] = await Promise.all([apiGet(`/work-orders/${row.id}`), loadFormOptions()]);
    } catch (e) { toast(errMsg(e), 'err'); return; }
    const woProj = projects.find((p) => Number(p.id) === Number(wo.project_id));
    const woCompany = companies.find((c) => Number(c.id) === Number(wo.billing_company_id));
    setModal({
      id: wo.id, mode: 'manual', order_number: wo.order_number,
      project_id: wo.project_id, subproject_id: wo.subproject_id || '',
      client_id: woProj?.client_id || woCompany?.client_id || '',
      billing_company_id: wo.billing_company_id || '', vendor_id: wo.vendor_id || '',
      category: wo.category || 'contractor', category_type: wo.category_type || 'material_labour',
      reference_number: wo.reference_number || '',
      order_date: (wo.order_date || '').slice(0, 10), expected_date: (wo.expected_date || '').slice(0, 10),
      min_billing_limit: wo.min_billing_limit ?? 0, billing_cycle: wo.billing_cycle || '',
      payment_duration: wo.payment_duration || '',
      file: null, fileNote: '', fileError: '',
      items: (wo.items || []).map((it) => ({
        wbs_code: it.wbs_code || '', description: it.description || '', unit: it.unit || '',
        quantity: Number(it.quantity) || 0, rate: Number(it.rate) || 0,
        retention_percent: Number(it.retention_percent) || 0, gst_percent: Number(it.gst_percent) || 0,
        tds_percent: it.tds_percent ?? '',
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
      tds: (amount * (Number(it.tds_percent) || 0)) / 100,
    };
  };
  const totals = (modal?.items || []).reduce((acc, it) => {
    const c = calc(it);
    acc.basic += c.amount; acc.gst += c.gst; acc.retention += c.retention; acc.tds += c.tds;
    if (it.description) acc.lines += 1;
    return acc;
  }, { basic: 0, gst: 0, retention: 0, tds: 0, lines: 0 });
  const nextChildSuffix = (parentCode) => {
    const prefix = `${normalizeWbs(parentCode)}.`;
    const nums = subCodes
      .filter((c) => normalizeWbs(c.code).startsWith(prefix))
      .map((c) => {
        const rest = String(c.code || '').slice(parentCode.length + 1);
        const match = rest.match(/^(\d+)$/);
        return match ? Number(match[1]) : 0;
      })
      .filter((n) => n > 0);
    return String(nums.length ? Math.max(...nums) + 1 : 1);
  };

  const openWbsCreate = (rowIndex = null) => {
    const parentCode = budgetWbsCodes[0] || '';
    setWbsCreateModal({
      parentCode,
      suffix: parentCode ? nextChildSuffix(parentCode) : '1',
      description: '',
      rowIndex,
      error: '',
    });
  };

  const saveNewChildWbs = async () => {
    if (!wbsCreateModal || !modal?.subproject_id || busy) return;
    const parentCode = String(wbsCreateModal.parentCode || '').trim();
    const suffix = String(wbsCreateModal.suffix || '').trim().replace(/^\.+/, '');
    const description = String(wbsCreateModal.description || '').trim();
    if (!parentCode) { setWbsCreateModal((p) => (p ? { ...p, error: 'Select a parent budget WBS code.' } : p)); return; }
    if (!suffix) { setWbsCreateModal((p) => (p ? { ...p, error: 'Enter a child code suffix (e.g. 1).' } : p)); return; }
    if (!description) { setWbsCreateModal((p) => (p ? { ...p, error: 'Enter a description.' } : p)); return; }
    const fullCode = `${parentCode}.${suffix}`;
    setBusy(true);
    try {
      await apiPost('/settings/wbs', {
        subproject_id: Number(modal.subproject_id),
        code: fullCode,
        description,
      });
      setWbsReloadKey((k) => k + 1);
      if (wbsCreateModal.rowIndex !== null && wbsCreateModal.rowIndex !== undefined) {
        setItem(wbsCreateModal.rowIndex, { wbs_code: fullCode, description });
      }
      toast(`${fullCode} created`);
      setWbsCreateModal(null);
    } catch (e) {
      const msg = errMsg(e);
      setWbsCreateModal((p) => (p ? { ...p, error: msg } : p));
      toast(msg, 'err');
    } finally { setBusy(false); }
  };

  const openBcModal = () => {
    const selectedProj = projects.find((p) => String(p.id) === String(modal?.project_id));
    setBcModal({
      name: '',
      client_id: selectedProj?.client_id ? String(selectedProj.client_id) : '',
      gstin: '',
      error: '',
    });
  };

  const saveBcModal = async () => {
    if (!bcModal || busy) return;
    const name = String(bcModal.name || '').trim();
    const clientId = bcModal.client_id ? Number(bcModal.client_id) : null;
    if (!clientId) {
      setBcModal((p) => (p ? { ...p, error: 'Select or add a client first.' } : p));
      return;
    }
    if (!name) {
      setBcModal((p) => (p ? { ...p, error: 'Enter billing company name.' } : p));
      return;
    }
    setBusy(true);
    try {
      const created = await apiPost('/billing-companies', {
        name,
        client_id: clientId,
        gstin: String(bcModal.gstin || '').trim() || null,
      });
      setCompanies((prev) => [...prev, created].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))));
      setModal((prev) => (prev ? { ...prev, billing_company_id: created.id } : prev));
      toast('Billing company added');
      setBcModal(null);
    } catch (e) {
      const msg = errMsg(e);
      setBcModal((p) => (p ? { ...p, error: msg } : p));
      toast(msg, 'err');
    } finally { setBusy(false); }
  };

  const allowedSubCodes = budgetWbsCodes.length > 0
    ? subCodes.filter((c) => {
        const code = normalizeWbs(c.code);
        return budgetWbsCodes.some((budgetCode) => {
          const head = normalizeWbs(budgetCode);
          return head && code.startsWith(`${head}.`) && code.length > head.length + 1;
        });
      })
    : subCodes;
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
            <option value="">All status</option><option value="validated">{isVendor ? 'Approved' : 'Validated'}</option><option value="rejected">Rejected</option><option value="closed">Closed</option>{!isVendor && <option value="draft">Draft</option>}
          </SearchableSelect>
          {!embedded && <Link className="btn" href="/settings/wbs?tab=wbs">Heads & WBS</Link>}
          {!readOnly && can('create') && <button className="btn primary" onClick={openCreate}>+ Add Order</button>}
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          {(() => {
            const showProjectCol = !embedded;
            const showSubprojectCol = !defaultSubprojectId;
            const showWideCols = !embedded;
            const colCount = (showWideCols ? 8 : 5) + (showProjectCol ? 1 : 0) + (showSubprojectCol ? 1 : 0);
            return (
          <table className="tbl responsive-tbl">
            <thead>
              <tr>
                <th style={{ whiteSpace: 'nowrap' }}>Order Number</th>
                {showProjectCol && <th className="col-extra" style={{ whiteSpace: 'nowrap' }}>Project</th>}
                {showSubprojectCol && <th className="col-extra" style={{ whiteSpace: 'nowrap' }}>Tower</th>}
                <th className="col-extra" style={{ whiteSpace: 'nowrap' }}>Vendor</th>
                {showWideCols && <th className="col-extra" style={{ whiteSpace: 'nowrap' }}>Order Date</th>}
                {showWideCols && <th className="col-extra" style={{ whiteSpace: 'nowrap' }}>Expected</th>}
                <th className="num" style={{ whiteSpace: 'nowrap' }}>Total Amount</th>
                {showWideCols && <th className="col-extra" style={{ whiteSpace: 'nowrap' }}>Type</th>}
                <th className="col-extra" style={{ whiteSpace: 'nowrap' }}>Status</th>
                <th className="col-extra" style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((w) => {
                const open = rowExp.isOpen(w.id);
                const statusBadge = w.status === 'validated'
                  ? <span className="pill green">{isVendor ? 'Approved' : 'Validated'}</span>
                  : w.status === 'rejected'
                    ? <span className="pill red">Rejected</span>
                    : w.status === 'closed'
                      ? <span className="pill gray">Closed</span>
                      : <span className="pill amber">Draft</span>;
                const actions = (
                  <div className="flex" style={{ gap: 5, flexWrap: 'nowrap', justifyContent: 'flex-end' }}>
                    <button className="btn xs icon-action" aria-label="Download work order PDF" title="Print / download PDF" onClick={() => window.open(`/work-orders/${w.id}?print=1`, '_blank')}><IcDownload /></button>
                    {!readOnly && !isVendor && can('edit') && <button className="btn xs icon-action" aria-label="Edit work order" title="Edit work order" onClick={() => openEdit(w)}><IcEdit /></button>}
                    {!readOnly && !isVendor && can('validate') && w.status === 'draft' && <button className="btn xs green icon-action" aria-label="Validate work order" title="Validate work order" onClick={() => setStatus(w, 'validated')}><IcCheckCircle /></button>}
                    {!readOnly && !isVendor && can('delete') && <button className="btn xs danger icon-action" aria-label="Delete work order" title="Delete work order" onClick={() => del(w)}><IcTrash /></button>}
                  </div>
                );
                return (
                  <Fragment key={w.id}>
                    <tr className={open ? 'row-expanded' : undefined}>
                      <td className="strong mono" style={{ fontSize: 12 }}>
                        <div className="row-primary-cell">
                          <RowToggle open={open} onClick={() => rowExp.toggle(w.id)} label={w.order_number} />
                          <div style={{ minWidth: 0 }}>
                            <Link className="hl-link mono row-primary-link wo-order-num-link" href={`/work-orders/${w.id}`} title="Open work order details">{w.order_number}</Link>
                            {!showWideCols && (
                              <div className="muted" style={{ fontSize: 11, fontFamily: 'inherit', fontWeight: 400, marginTop: 2 }}>
                                {fmtDate(w.order_date)}{w.expected_date ? ` → ${fmtDate(w.expected_date)}` : ''} • {CAT_TYPES[w.category_type]}
                              </div>
                            )}
                          </div>
                        </div>
                      </td>
                      {showProjectCol && <td className="col-extra" style={{ whiteSpace: 'nowrap' }}><EntityDetailsLink entity="project" className="hl-link" href={`/projects/${w.project?.id}`}>{w.project?.name}</EntityDetailsLink></td>}
                      {showSubprojectCol && <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{w.subproject?.id ? <EntityDetailsLink entity="subproject" className="hl-link" href={`/subprojects/${w.subproject.id}`}>{w.subproject.name}</EntityDetailsLink> : '—'}</td>}
                      <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{w.vendor?.name}</td>
                      {showWideCols && <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{fmtDate(w.order_date)}</td>}
                      {showWideCols && <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{fmtDate(w.expected_date)}</td>}
                      <td className="num strong" style={{ whiteSpace: 'nowrap' }}>{inr(w.total_amount)}</td>
                      {showWideCols && <td className="col-extra" style={{ whiteSpace: 'nowrap' }}><span className="pill gray">{CAT_TYPES[w.category_type]}</span></td>}
                      <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{statusBadge}</td>
                      <td className="col-extra" style={{ whiteSpace: 'nowrap', textAlign: 'right' }}>{actions}</td>
                    </tr>
                    {open && (
                      <tr className="row-detail">
                        <td colSpan={colCount}>
                          <div className="row-detail-grid">
                            {showProjectCol && <div className="row-detail-item"><span>Project</span><b><EntityDetailsLink entity="project" className="hl-link" href={`/projects/${w.project?.id}`}>{w.project?.name}</EntityDetailsLink></b></div>}
                            {showSubprojectCol && <div className="row-detail-item"><span>Tower</span><b>{w.subproject?.id ? <EntityDetailsLink entity="subproject" className="hl-link" href={`/subprojects/${w.subproject.id}`}>{w.subproject.name}</EntityDetailsLink> : '—'}</b></div>}
                            <div className="row-detail-item"><span>Vendor</span><b>{w.vendor?.name || '—'}</b></div>
                            <div className="row-detail-item"><span>Order Date</span><b>{fmtDate(w.order_date)}</b></div>
                            <div className="row-detail-item"><span>Expected</span><b>{fmtDate(w.expected_date)}</b></div>
                            <div className="row-detail-item"><span>Type</span><span><span className="pill gray">{CAT_TYPES[w.category_type]}</span></span></div>
                            <div className="row-detail-item"><span>Status</span><span>{statusBadge}</span></div>
                            <div className="row-detail-item span-2"><span>Actions</span>{actions}</div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {orders.length === 0 && <tr><td colSpan={colCount}><div className="empty"><div className="big">📋</div>No work orders found</div></td></tr>}
            </tbody>
          </table>
            );
          })()}
        </div>
        <PaginationControls meta={meta} itemCount={orders.length} onPageChange={setPage} />
      </div>

      {modal && (
        <Modal size="xl" title={modal.id ? `Edit Work Order — ${modal.order_number || ''}` : 'New Work Order'} onClose={() => setModal(null)}
          footer={<><button className="btn" onClick={() => setModal(null)}>Cancel</button><button className="btn primary" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : modal.id ? 'Save Changes' : 'Create Work Order'}</button></>}>
          <div className="form-grid" style={{ marginBottom: 16 }}>
            <div className="field"><label>Project *</label>
              <SearchableSelect className="input" disabled={!!modal.id || !!defaultProjectId} value={modal.project_id} onChange={(e) => {
                const nextProjId = e.target.value;
                const nextProj = projects.find((p) => String(p.id) === String(nextProjId));
                setModal({ ...modal, project_id: nextProjId, subproject_id: '', client_id: nextProj?.client_id || '', billing_company_id: '' });
              }}>
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </SearchableSelect>
            </div>
            <div className="field"><label>Sub Project (Tower) *</label>
              <SearchableSelect className="input" disabled={!!modal.id || !!defaultSubprojectId} value={modal.subproject_id} onChange={(e) => setModal({ ...modal, subproject_id: e.target.value })}>
                <option value="">Select tower…</option>
                {subs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </SearchableSelect>
            </div>
            {(() => {
              const selectedProj = projects.find((p) => String(p.id) === String(modal.project_id));
              const projClientId = selectedProj?.client_id ? Number(selectedProj.client_id) : null;
              const filteredCompanies = projClientId
                ? companies.filter((c) => Number(c.client_id) === projClientId)
                : companies;
              const hasCurrentCompany = !modal.billing_company_id || filteredCompanies.some((c) => Number(c.id) === Number(modal.billing_company_id));
              const companyOptions = hasCurrentCompany
                ? filteredCompanies
                : [...filteredCompanies, ...companies.filter((c) => Number(c.id) === Number(modal.billing_company_id))];
              return (
                <div className="field">
                  <label>Billing Company</label>
                  <div className="asel">
                    <SearchableSelect
                      className="input"
                      value={modal.billing_company_id || ''}
                      onChange={(e) => setModal({ ...modal, billing_company_id: e.target.value })}
                    >
                      <option value="">— Select —</option>
                      {companyOptions.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name}{c.client?.name ? ` (${c.client.name})` : ''}
                        </option>
                      ))}
                    </SearchableSelect>
                    {hasPerm(user, 'billing_companies', 'create') && (
                      <button
                        type="button"
                        className="asel-btn"
                        aria-label="Add billing company"
                        title="Add billing company (with client relation)"
                        onClick={openBcModal}
                      >
                        <IcPlus />
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
            <div className="field"><label>Vendor *</label>
              <AddableSelect
                value={modal.vendor_id || ''}
                options={vendors}
                labelKey="name"
                allowAdd={hasPerm(user, 'vendors', 'create')}
                addTitle="Add vendor"
                placeholder="— Select —"
                onAdd={async ({ label }) => {
                  const created = await apiPost('/vendors', { name: label });
                  setVendors((prev) => [...prev, created].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))));
                  toast('Vendor added');
                  return created;
                }}
                onChange={(v) => setModal({ ...modal, vendor_id: v || '' })}
              />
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
              <AddableSelect
                value={modal.billing_cycle || ''}
                valueKey="label"
                options={options.billing_cycle || []}
                addType="billing_cycle"
                addTitle="Add billing cycle"
                placeholder="— Select billing cycle —"
                onChange={(v) => setModal({ ...modal, billing_cycle: v })}
              />
            </div>
            <div className="field"><label>Payment Duration</label>
              <AddableSelect
                value={modal.payment_duration || ''}
                valueKey="label"
                options={options.payment_cycle || []}
                addType="payment_cycle"
                addTitle="Add payment cycle"
                placeholder="— Select payment duration —"
                onChange={(v) => setModal({ ...modal, payment_duration: v })}
              />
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
              <div className="hint">Header row: WBS | Description | Unit | Quantity | Rates | Retention % | GST % | TDS % (optional).</div>
              {modal.fileNote && <div className="pill green" style={{ marginTop: 8 }}>✓ {modal.fileNote}</div>}
              {modal.fileError && <div className="wbs-validation-error" role="alert" style={{ marginTop: 8 }}>{modal.fileError}</div>}
            </div>
          )}

          {modal.mode === 'manual' && (
            <>
              {modal.subproject_id && budgetWbsCodes.length > 0 && allowedSubCodes.length === 0 && (
                <div className="flex-between mb8" style={{ gap: 10, flexWrap: 'wrap', padding: '8px 12px', border: '1px solid var(--amber)', borderRadius: 8 }}>
                  <span className="hint" style={{ color: 'var(--amber)' }}>
                    No child WBS codes found under this tower&apos;s budget heads yet.
                  </span>
                  {canCreateWbs ? (
                    <button type="button" className="btn xs primary" onClick={() => openWbsCreate(0)}>+ Create child WBS</button>
                  ) : (
                    <Link className="hl-link" style={{ fontSize: 12.5 }} href="/settings/wbs?tab=wbs">Open Heads &amp; WBS</Link>
                  )}
                </div>
              )}
              <div className="table-wrap card" style={{ boxShadow: 'none', maxHeight: 340, overflowY: 'auto' }}>
                <table className="tbl">
                  <thead>
                    <tr>
                      <th style={{ minWidth: 185 }}>
                        <div className="flex-between" style={{ gap: 6 }}>
                          <span>WBS</span>
                          {canCreateWbs && modal.subproject_id && budgetWbsCodes.length > 0 && (
                            <button type="button" className="hl-link" style={{ background: 'none', border: 0, padding: 0, fontSize: 11, fontWeight: 700, cursor: 'pointer', textTransform: 'none' }}
                              onClick={() => openWbsCreate(null)}>+ New</button>
                          )}
                        </div>
                      </th>
                      <th style={{ minWidth: 200 }}>Description</th>
                      <th style={{ width: 120 }}>Unit</th>
                      <th style={{ minWidth: 74 }}>Qty</th>
                      <th style={{ minWidth: 90 }}>Rate</th>
                      <th style={{ width: 108 }}>Retention %</th>
                      <th style={{ width: 102 }}>GST %</th>
                      <th style={{ width: 88 }}>TDS %</th>
                      <th className="num" style={{ minWidth: 95 }}>Amount</th>
                      <th></th>
                    </tr>
                  </thead>
                  <tbody>
                    {modal.items.map((it, i) => {
                      const c = calc(it);
                      const hasRowCode = !it.wbs_code || allowedSubCodes.some((sc) => sc.code === it.wbs_code);
                      const hasSelectedWbs = !!it.wbs_code;
                      return (
                        <tr key={i}>
                          <td>
                            <SearchableSelect
                              className="input sm mono"
                              style={{ minWidth: 175 }}
                              value={it.wbs_code || ''}
                              onChange={(e) => {
                                const nextCode = e.target.value;
                                const nextObj = allowedSubCodes.find((sc) => sc.code === nextCode) || subCodes.find((sc) => sc.code === nextCode);
                                setItem(i, {
                                  wbs_code: nextCode,
                                  description: nextCode ? (nextObj?.description || '') : '',
                                });
                              }}
                            >
                              <option value="">
                                {allowedSubCodes.length ? '— Select WBS —' : 'No child WBS codes'}
                              </option>
                              {!hasRowCode && it.wbs_code && (
                                <option value={it.wbs_code}>{it.wbs_code}</option>
                              )}
                              {allowedSubCodes.map((sc) => (
                                <option key={sc.id} value={sc.code}>{sc.code}</option>
                              ))}
                            </SearchableSelect>
                          </td>
                          <td>
                            <input
                              className="input sm"
                              style={{ minWidth: 200 }}
                              value={it.description}
                              readOnly={hasSelectedWbs}
                              title={hasSelectedWbs ? 'Auto-filled from selected WBS code (read-only)' : undefined}
                              onChange={(e) => { if (!hasSelectedWbs) setItem(i, { description: e.target.value }); }}
                              placeholder={hasSelectedWbs ? 'Auto-filled from WBS' : 'Select WBS to auto-fill'}
                            />
                          </td>
                          <td>
                            <AddableSelect size="sm" value={it.unit || ''} valueKey="label" options={options.unit}
                              allowAdd={false} placeholder="—"
                              onChange={(v) => setItem(i, { unit: v })} />
                          </td>
                          <td><input className="input sm" style={{ minWidth: 68 }} type="number" step="any" value={it.quantity} onChange={(e) => setItem(i, { quantity: e.target.value })} /></td>
                          <td><input className="input sm" style={{ minWidth: 84 }} type="number" step="any" value={it.rate} onChange={(e) => setItem(i, { rate: e.target.value })} /></td>
                          <td>
                            <AddableSelect size="sm" value={it.retention_percent} valueKey="value" options={options.retention_rate}
                              allowAdd={false} placeholder="—"
                              onChange={(v) => setItem(i, { retention_percent: v === '' ? 0 : Number(v) })} />
                          </td>
                          <td>
                            <AddableSelect size="sm" value={it.gst_percent} valueKey="value" options={options.gst_rate}
                              allowAdd={false} placeholder="—"
                              onChange={(v) => setItem(i, { gst_percent: v === '' ? 0 : Number(v) })} />
                          </td>
                          <td>
                            <select className="input sm" aria-label="TDS %" value={it.tds_percent ?? ''}
                              onChange={(e) => setItem(i, { tds_percent: e.target.value === '' ? '' : Number(e.target.value) })}>
                              <option value="">—</option>
                              {(options.tds_rate || []).map((r) => <option key={r.id} value={r.value}>{Number(r.value)}%</option>)}
                            </select>
                          </td>
                          <td className="num">
                            {inr(c.amount, false)}
                            <div className="muted" style={{ fontSize: 10.5 }}>+GST {inr(c.gst, false)}</div>
                            {c.tds > 0 && <div className="muted" style={{ fontSize: 10.5 }}>−TDS {inr(c.tds, false)}</div>}
                          </td>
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
                  <div><div className="k">TDS</div><div className="v">−{inr(totals.tds)}</div></div>
                  <div><div className="k">BOQ Total</div><div className="v big">{inr(totals.basic)}</div></div>
                </div>
              </div>
            </>
          )}
        </Modal>
      )}

      {wbsCreateModal && (
        <Modal
          title="Create Child WBS Code"
          onClose={() => setWbsCreateModal(null)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setWbsCreateModal(null)}>Cancel</button>
              <button type="button" className="btn primary" disabled={busy} onClick={saveNewChildWbs}>
                {busy ? <span className="spinner" /> : 'Save WBS'}
              </button>
            </>
          }
        >
          <div className="form-grid">
            <div className="field span-full">
              <label>Parent budget WBS code <span className="req" aria-hidden="true">*</span></label>
              <SearchableSelect
                className="input mono"
                value={wbsCreateModal.parentCode}
                onChange={(e) => {
                  const nextParent = e.target.value;
                  setWbsCreateModal((p) => (p ? { ...p, parentCode: nextParent, suffix: nextParent ? nextChildSuffix(nextParent) : '', error: '' } : p));
                }}
              >
                <option value="">Select parent budget WBS…</option>
                {budgetWbsCodes.map((code) => (
                  <option key={code} value={code}>{code}</option>
                ))}
              </SearchableSelect>
            </div>
            <div className="field span-full">
              <label htmlFor="wo-child-wbs-suffix">Child WBS code <span className="req" aria-hidden="true">*</span></label>
              <div className="flex" style={{ gap: 6, alignItems: 'center' }}>
                <span className="mono muted" style={{ whiteSpace: 'nowrap' }}>{wbsCreateModal.parentCode || 'PARENT'}.</span>
                <input
                  id="wo-child-wbs-suffix"
                  className="input mono"
                  value={wbsCreateModal.suffix}
                  onChange={(e) => setWbsCreateModal((p) => (p ? { ...p, suffix: e.target.value, error: '' } : p))}
                  placeholder="1"
                />
              </div>
              <div className="hint">Full code: <b className="mono">{wbsCreateModal.parentCode || 'PARENT'}.{wbsCreateModal.suffix || '1'}</b></div>
            </div>
            <div className="field span-full">
              <label htmlFor="wo-child-wbs-desc">Description <span className="req" aria-hidden="true">*</span></label>
              <input
                id="wo-child-wbs-desc"
                className="input"
                value={wbsCreateModal.description}
                onChange={(e) => setWbsCreateModal((p) => (p ? { ...p, description: e.target.value, error: '' } : p))}
                placeholder="e.g. Foundation excavation in soft soil"
              />
            </div>
            {wbsCreateModal.error && (
              <div className="field span-full">
                <div className="field-error" role="alert">{wbsCreateModal.error}</div>
              </div>
            )}
          </div>
        </Modal>
      )}

      {bcModal && (() => {
        const selectedProj = projects.find((p) => String(p.id) === String(modal?.project_id));
        const projClientId = selectedProj?.client_id ? Number(selectedProj.client_id) : null;
        return (
          <Modal
            title="Add Billing Company"
            onClose={() => setBcModal(null)}
            footer={
              <>
                <button type="button" className="btn" onClick={() => setBcModal(null)}>Cancel</button>
                <button type="button" className="btn primary" disabled={busy} onClick={saveBcModal}>
                  {busy ? <span className="spinner" /> : 'Save Billing Company'}
                </button>
              </>
            }
          >
            <div className="form-grid">
              <div className="field span-full">
                <div className="hint">
                  Relation: <b>{selectedProj?.name || 'Project'}</b> → <b>Client</b> → <b>Billing Company</b>
                </div>
              </div>
              <div className="field span-full">
                <label>
                  Client <span className="req" aria-hidden="true">*</span>
                  {projClientId ? <span className="muted" style={{ fontWeight: 400 }}> (linked to {selectedProj?.name})</span> : null}
                </label>
                <AddableSelect
                  value={bcModal.client_id || ''}
                  options={clients}
                  labelKey="name"
                  disabled={!!projClientId}
                  allowAdd={!projClientId && hasPerm(user, 'clients', 'create')}
                  addTitle="Add client"
                  placeholder="— Select client —"
                  onAdd={async ({ label }) => {
                    const created = await apiPost('/clients', { name: label });
                    setClients((prev) => [...prev, created].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))));
                    toast('Client added');
                    return created;
                  }}
                  onChange={(v) => setBcModal((p) => (p ? { ...p, client_id: v || '', error: '' } : p))}
                />
              </div>
              <div className="field span-full">
                <label htmlFor="wo-bc-name">Billing company name <span className="req" aria-hidden="true">*</span></label>
                <input
                  id="wo-bc-name"
                  className="input"
                  value={bcModal.name}
                  onChange={(e) => setBcModal((p) => (p ? { ...p, name: e.target.value, error: '' } : p))}
                  placeholder="e.g. ABC Infra Pvt. Ltd."
                />
              </div>
              <div className="field span-full">
                <label htmlFor="wo-bc-gstin">GSTIN <span className="muted" style={{ fontWeight: 400 }}>(optional)</span></label>
                <input
                  id="wo-bc-gstin"
                  className="input mono"
                  value={bcModal.gstin}
                  onChange={(e) => setBcModal((p) => (p ? { ...p, gstin: e.target.value.toUpperCase() } : p))}
                  placeholder="e.g. 27AABCU9603R1ZM"
                />
              </div>
              {bcModal.error && (
                <div className="field span-full">
                  <div className="field-error" role="alert">{bcModal.error}</div>
                </div>
              )}
            </div>
          </Modal>
        );
      })()}
    </>
  );

  return embedded ? content : <AppShell title="Work Order" crumbs={<><b>Home</b> • Work Order • Work Order</>}>{content}</AppShell>;
}
