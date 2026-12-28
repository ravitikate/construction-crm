'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { Fragment, useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import EntityDetailsLink from '@/components/EntityDetailsLink';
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

const emptyItem = () => ({ wbs_code: '', description: '', unit: '', quantity: 0, rate: 0, retention_percent: 0, gst_percent: 18 });
const CAT_TYPES = { material: 'Material', labour: 'Labour', material_labour: 'Material + Labour', service: 'Service' };

export default function PurchaseOrdersPage({ embedded = false, defaultProjectId = '', defaultSubprojectId = '', readOnly = false } = {}) {
  const { user } = useAuth();
  const toast = useToast();
  const rowExp = useExpandableRows();
  const options = useOptions();
  const [orders, setOrders] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [vendors, setVendors] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [projects, setProjects] = useState([]);
  const [subs, setSubs] = useState([]);
  const [modal, setModal] = useState(null);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [busy, setBusy] = useState(false);
  const [products, setProducts] = useState([]);
  const quickAddProduct = async (rowIndex) => {
    const typed = (modal?.items?.[rowIndex]?.description || '').trim();
    const name = typed || window.prompt('New product name:')?.trim();
    if (!name) return;
    try {
      const created = await apiPost('/products', {
        name,
        unit: modal?.items?.[rowIndex]?.unit || null,
        default_rate: Number(modal?.items?.[rowIndex]?.rate) || 0,
        is_active: true,
      });
      setProducts((prev) => [...prev, created]);
      setItem(rowIndex, { description: created.name, unit: created.unit || modal.items[rowIndex].unit, rate: created.default_rate ?? modal.items[rowIndex].rate });
      toast(`Product "${created.name}" added`);
    } catch (e) { toast(errMsg(e), 'err'); }
  };
  const fileRef = useRef(null);

  const subCodes = useWbsCodes(modal?.subproject_id).filter((c) => c.depth > 0);

  const can = (a) => hasPerm(user, 'purchase_orders', a);
  const isVendor = user?.user_type === 'vendor';

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (defaultProjectId) params.set('project_id', String(defaultProjectId));
      if (defaultSubprojectId) params.set('subproject_id', String(defaultSubprojectId));
      if (search) params.set('search', search);
      if (statusFilter) params.set('status', statusFilter);
      const result = await apiGet(`/purchase-orders?${params}`);
      setOrders(result.data || []);
      setMeta(result);
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [page, search, statusFilter, defaultProjectId, defaultSubprojectId, toast]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => { apiGet('/products?active=1&page=1&per_page=100').then((r) => setProducts(Array.isArray(r) ? r : (r?.data || []))).catch(() => {}); }, []);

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
    if (!modal?.project_id) return;
    apiGet(`/subprojects?project_id=${modal.project_id}&page=1&per_page=100`).then((result) => setSubs(result.data || [])).catch((e) => toast(errMsg(e), 'err'));
  }, [modal?.project_id]);

  const openCreate = async () => {
    let formOptions;
    try { formOptions = await loadFormOptions(); } catch (e) { toast(errMsg(e), 'err'); return; }
    const p0 = (defaultProjectId && formOptions.projects.find((p) => String(p.id) === String(defaultProjectId)))
      || formOptions.projects.find((p) => p.is_active !== false)
      || formOptions.projects[0];
    setModal({
      mode: 'manual',
      project_id: p0?.id || '', subproject_id: defaultSubprojectId ? Number(defaultSubprojectId) : '', billing_company_id: formOptions.companies[0]?.id || '', vendor_id: formOptions.vendors[0]?.id || '',
      category: 'material', category_type: 'material', reference_number: '',
      order_date: new Date().toISOString().slice(0, 10), expected_date: '',
      min_billing_limit: 0, billing_cycle: options.billing_cycle?.[0]?.label || 'Monthly',
      payment_duration: options.payment_cycle?.[0]?.label || '30 days', retention_percent: 0, notes: '',
      file: null, fileNote: '', items: [{ ...emptyItem() }],
    });
  };

  const openEdit = async (row) => {
    let po = row;
    try {
      [po] = await Promise.all([apiGet(`/purchase-orders/${row.id}`), loadFormOptions()]);
    } catch (e) { toast(errMsg(e), 'err'); return; }
    setModal({
      id: po.id, mode: 'manual', order_number: po.order_number,
      project_id: po.project_id, subproject_id: po.subproject_id || '',
      billing_company_id: po.billing_company_id || '', vendor_id: po.vendor_id || '',
      category: po.category || 'material', category_type: po.category_type || 'material',
      reference_number: po.reference_number || '',
      order_date: (po.order_date || '').slice(0, 10), expected_date: (po.expected_date || '').slice(0, 10),
      min_billing_limit: po.min_billing_limit ?? 0, billing_cycle: po.billing_cycle || 'Monthly',
      payment_duration: po.payment_duration || '30 days', retention_percent: po.retention_percent ?? 0,
      notes: po.notes || '',
      file: null, fileNote: '',
      items: (po.items || []).map((it) => ({
        wbs_code: it.wbs_code || '', description: it.description || '', unit: it.unit || '',
        quantity: Number(it.quantity) || 0, rate: Number(it.rate) || 0,
        retention_percent: Number(it.retention_percent) || 0, gst_percent: Number(it.gst_percent) || 0,
      })),
    });
  };

  const setItem = (i, patch) => setModal({ ...modal, items: modal.items.map((it, idx) => (idx === i ? { ...it, ...patch } : it)) });
  /** A code from Settings → Heads & WBS also fills in an empty description. */
  const fillDescription = (i) => {
    const known = subCodes.find((c) => c.code === modal.items[i].wbs_code);
    if (known && !modal.items[i].description) setItem(i, { description: known.description || '' });
  };
  const addItem = () => setModal({ ...modal, items: [...modal.items, { ...emptyItem() }] });
  const removeItem = (i) => setModal({ ...modal, items: modal.items.filter((_, idx) => idx !== i) });

  const parseFile = async (file) => {
    if (!file) return;
    setBusy(true);
    try {
      const fd = new FormData(); fd.append('file', file);
      const d = await api('/purchase-orders/parse', { method: 'POST', formData: fd });
      setModal((m) => ({ ...m, file, items: d.items, fileNote: `Loaded ${d.count} rows from ${file.name} — review below, then save.` }));
      toast(`Imported ${d.count} rows from Excel`);
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const save = async () => {
    const items = modal.items.filter((it) => it.description);
    if (items.length === 0) { toast('Add at least one item', 'err'); return; }
    setBusy(true);
    try {
      const payload = { ...modal, items }; delete payload.file; delete payload.fileNote; delete payload.mode;
      if (modal.id) { await apiPut(`/purchase-orders/${modal.id}`, payload); toast('Purchase order updated'); }
      else { await apiPost('/purchase-orders', payload); toast('Purchase order created'); }
      setModal(null); await load();
    } catch (e) {
      const msg = e?.errors ? Object.values(e.errors).flat()[0] : errMsg(e);
      toast(msg, 'err');
    } finally { setBusy(false); }
  };

  const setStatus = async (po, status) => {
    try { await apiPatch(`/purchase-orders/${po.id}/status`, { status }); toast(`Purchase order ${status}`); await load(); }
    catch (e) { toast(errMsg(e), 'err'); }
  };

  const del = async (po) => {
    if (!(await confirmAction('Delete this purchase order?', { confirmText: 'Delete', danger: true }))) return;
    try { await apiDelete(`/purchase-orders/${po.id}`); toast('Deleted'); await load(); } catch (e) { toast(errMsg(e), 'err'); }
  };

  const calc = (it) => {
    const amount = (Number(it.quantity) || 0) * (Number(it.rate) || 0);
    return { amount, gst: (amount * (Number(it.gst_percent) || 0)) / 100, retention: (amount * (Number(it.retention_percent) || 0)) / 100 };
  };
  const totals = (modal?.items || []).reduce((acc, it) => {
    const c = calc(it);
    acc.basic += c.amount; acc.gst += c.gst; acc.retention += c.retention;
    if (it.description) acc.lines += 1;
    return acc;
  }, { basic: 0, gst: 0, retention: 0, lines: 0 });

  const catOptions = options.category?.length ? options.category : [{ id: 'material', label: 'Material', meta: 'material' }, { id: 'service', label: 'Service', meta: 'service' }, { id: 'works', label: 'Works', meta: 'works' }];
  const catTypeOptions = options.category_type?.length ? options.category_type : Object.entries(CAT_TYPES).map(([k, v]) => ({ id: k, label: v, meta: k }));
  const cycleOptions = options.billing_cycle || [];
  const payOptions = options.payment_cycle || [];

  const content = (
    <>
      <div className="page-head">
        <div>{embedded ? <h3 className="card-title" style={{ margin: 0 }}>Purchase Orders</h3> : <h1>Purchase Orders</h1>}
        <span className="sub">{readOnly ? 'Combined purchase orders across all towers (read-only). Select a tower to create or edit.' : (isVendor ? 'Your assigned purchase orders' : 'Material, service and works purchase orders keyed to budget WBS codes')}</span></div>
        <div className="actions">
          <input className="input" style={{ width: 220 }} placeholder="Search order no. / vendor…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <SearchableSelect className="input" style={{ width: 130 }} value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
            <option value="">All status</option><option value="validated">{isVendor ? 'Approved' : 'Validated'}</option><option value="closed">Closed</option>{!isVendor && <><option value="draft">Draft</option><option value="cancelled">Cancelled</option></>}
          </SearchableSelect>
          {!readOnly && can('create') && <button className="btn primary" onClick={openCreate}>+ New Purchase Order</button>}
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table className="tbl responsive-tbl">
            <thead>
              <tr>
                <th>PO Number</th>
                <th className="col-extra">Project</th>
                <th className="col-extra">Tower</th>
                <th className="col-extra">Vendor</th>
                <th className="col-extra">Order Date</th>
                <th className="col-extra">Expected</th>
                <th className="num">Total Amount</th>
                <th className="col-extra">Type</th>
                <th className="col-extra">Status</th>
                <th className="col-extra" style={{ width: 220 }}></th>
              </tr>
            </thead>
            <tbody>
              {orders.map((w) => {
                const open = rowExp.isOpen(w.id);
                const statusBadge = w.status === 'validated'
                  ? <span className="pill green">{isVendor ? 'Approved' : 'Validated'}</span>
                  : w.status === 'closed'
                    ? <span className="pill gray">Closed</span>
                    : w.status === 'cancelled'
                      ? <span className="pill red">Cancelled</span>
                      : <span className="pill amber">Draft</span>;
                const actions = (
                  <div className="action-btn-row">
                    <button className="btn xs icon-action" aria-label="Download purchase order PDF" title="Print / download PDF" onClick={() => window.open(`/purchase-orders/${w.id}?print=1`, '_blank')}><IcDownload /></button>
                    {!readOnly && !isVendor && can('edit') && <button className="btn xs icon-action" aria-label="Edit purchase order" title="Edit purchase order" onClick={() => openEdit(w)}><IcEdit /></button>}
                    {!readOnly && !isVendor && can('validate') && w.status === 'draft' && <button className="btn xs green icon-action" aria-label="Validate purchase order" title="Validate purchase order" onClick={() => setStatus(w, 'validated')}><IcCheckCircle /></button>}
                    {!readOnly && !isVendor && can('delete') && <button className="btn xs danger icon-action" aria-label="Delete purchase order" title="Delete purchase order" onClick={() => del(w)}><IcTrash /></button>}
                  </div>
                );
                return (
                  <Fragment key={w.id}>
                    <tr className={open ? 'row-expanded' : undefined}>
                      <td>
                        <div className="row-primary-cell">
                          <RowToggle open={open} onClick={() => rowExp.toggle(w.id)} label={w.order_number} />
                          <Link className="hl-link mono row-primary-link" style={{ fontSize: 12.5 }} href={`/purchase-orders/${w.id}`} title="Open purchase order details">{w.order_number}</Link>
                        </div>
                      </td>
                      <td className="col-extra"><EntityDetailsLink entity="project" className="hl-link" href={`/projects/${w.project?.id}`}>{w.project?.name}</EntityDetailsLink></td>
                      <td className="col-extra">{w.subproject?.name}</td>
                      <td className="col-extra">{w.vendor?.name}</td>
                      <td className="col-extra">{fmtDate(w.order_date)}</td>
                      <td className="col-extra">{fmtDate(w.expected_date)}</td>
                      <td className="num strong">{inr(w.total_amount)}</td>
                      <td className="col-extra"><span className="pill gray">{CAT_TYPES[w.category_type] || w.category_type}</span></td>
                      <td className="col-extra">{statusBadge}</td>
                      <td className="col-extra">{actions}</td>
                    </tr>
                    {open && (
                      <tr className="row-detail">
                        <td colSpan={10}>
                          <div className="row-detail-grid">
                            <div className="row-detail-item"><span>Project</span><b><EntityDetailsLink entity="project" className="hl-link" href={`/projects/${w.project?.id}`}>{w.project?.name}</EntityDetailsLink></b></div>
                            <div className="row-detail-item"><span>Tower</span><b>{w.subproject?.name || '—'}</b></div>
                            <div className="row-detail-item"><span>Vendor</span><b>{w.vendor?.name || '—'}</b></div>
                            <div className="row-detail-item"><span>Order Date</span><b>{fmtDate(w.order_date)}</b></div>
                            <div className="row-detail-item"><span>Expected</span><b>{fmtDate(w.expected_date)}</b></div>
                            <div className="row-detail-item"><span>Type</span><span><span className="pill gray">{CAT_TYPES[w.category_type] || w.category_type}</span></span></div>
                            <div className="row-detail-item"><span>Status</span><span>{statusBadge}</span></div>
                            <div className="row-detail-item span-2"><span>Actions</span>{actions}</div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {orders.length === 0 && <tr><td colSpan={10}><div className="empty"><div className="big">🛒</div>No purchase orders found</div></td></tr>}
            </tbody>
          </table>
        </div>
        <PaginationControls meta={meta} itemCount={orders.length} onPageChange={setPage} />
      </div>

      {modal && (
        <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setModal(null)}>
          <div className="modal" style={{ maxWidth: 1080 }}>
            <div className="modal-head">
              <h3>{modal.id ? `Edit ${modal.order_number}` : 'New Purchase Order'}</h3>
              <button className="x" onClick={() => setModal(null)}>✕</button>
            </div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field">
                  <label>Project *</label>
                  <SearchableSelect className="input" disabled={!!modal.id || !!defaultProjectId} value={modal.project_id} onChange={(e) => setModal({ ...modal, project_id: e.target.value, subproject_id: '' })}>
                    <option value="">— Select —</option>
                    {projects.map((p) => <option key={p.id} value={p.id}>{p.name}{p.is_active === false ? ' (inactive)' : ''}</option>)}
                  </SearchableSelect>
                </div>
                <div className="field">
                  <label>Tower / Subproject *</label>
                  <SearchableSelect className="input" disabled={!modal.project_id || !!modal.id || !!defaultSubprojectId} value={modal.subproject_id} onChange={(e) => setModal({ ...modal, subproject_id: e.target.value })}>
                    <option value="">— Select —</option>
                    {subs.map((s) => <option key={s.id} value={s.id}>{s.name}{s.code ? ` (${s.code})` : ''}</option>)}
                  </SearchableSelect>
                </div>
                <div className="field">
                  <label>Vendor *</label>
                  <SearchableSelect className="input" value={modal.vendor_id} onChange={(e) => setModal({ ...modal, vendor_id: e.target.value })}>
                    <option value="">— Select —</option>
                    {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                  </SearchableSelect>
                </div>
                <div className="field">
                  <label>Billing company</label>
                  <SearchableSelect className="input" value={modal.billing_company_id || ''} onChange={(e) => setModal({ ...modal, billing_company_id: e.target.value || null })}>
                    <option value="">— None —</option>
                    {companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </SearchableSelect>
                </div>
                <div className="field">
                  <label>Category</label>
                  <SearchableSelect className="input" value={modal.category} onChange={(e) => setModal({ ...modal, category: e.target.value })}>
                    {catOptions.map((c) => <option key={c.meta || c.id} value={c.meta || c.label.toLowerCase()}>{c.label}</option>)}
                  </SearchableSelect>
                </div>
                <div className="field">
                  <label>Category type</label>
                  <SearchableSelect className="input" value={modal.category_type} onChange={(e) => setModal({ ...modal, category_type: e.target.value })}>
                    {catTypeOptions.map((c) => <option key={c.meta || c.id} value={c.meta || c.label.toLowerCase()}>{c.label}</option>)}
                  </SearchableSelect>
                </div>
                <div className="field"><label>Reference no.</label><input className="input" value={modal.reference_number} onChange={(e) => setModal({ ...modal, reference_number: e.target.value })} /></div>
                <div className="field"><label>Order date *</label><input className="input" type="date" value={modal.order_date} onChange={(e) => setModal({ ...modal, order_date: e.target.value })} /></div>
                <div className="field"><label>Expected date</label><input className="input" type="date" value={modal.expected_date} onChange={(e) => setModal({ ...modal, expected_date: e.target.value })} /></div>
                <div className="field"><label>Min billing limit (₹)</label><input className="input" type="number" value={modal.min_billing_limit} onChange={(e) => setModal({ ...modal, min_billing_limit: e.target.value })} /></div>
                <div className="field"><label>Billing cycle</label>
                  {cycleOptions.length ? (
                    <AddableSelect value={modal.billing_cycle} options={cycleOptions} valueKey="label" addType="billing_cycle" addTitle="Add billing cycle" onChange={(v) => setModal({ ...modal, billing_cycle: v })} />
                  ) : <input className="input" value={modal.billing_cycle} onChange={(e) => setModal({ ...modal, billing_cycle: e.target.value })} />}
                </div>
                <div className="field"><label>Payment cycle</label>
                  {payOptions.length ? (
                    <AddableSelect value={modal.payment_duration} options={payOptions} valueKey="label" addType="payment_cycle" addTitle="Add payment cycle" onChange={(v) => setModal({ ...modal, payment_duration: v })} />
                  ) : <input className="input" value={modal.payment_duration} onChange={(e) => setModal({ ...modal, payment_duration: e.target.value })} />}
                </div>
                <div className="field"><label>Retention %</label><input className="input" type="number" value={modal.retention_percent} onChange={(e) => setModal({ ...modal, retention_percent: e.target.value })} /></div>
                <div className="field span-full"><label>Notes</label><textarea className="input" rows={2} value={modal.notes || ''} onChange={(e) => setModal({ ...modal, notes: e.target.value })} /></div>
              </div>

              <div className="flex-between mt14" style={{ alignItems: 'center' }}>
                <div>
                  <div className="strong">Purchase Items (Products)</div>
                  <div className="hint">WBS codes must be a sub-code of a budget WBS (e.g. <span className="mono">PLN-0001-Bldg-1.1</span>, <span className="mono">…-1.2</span>, <span className="mono">…-1.1.1</span>)</div>
                </div>
                <div className="flex" style={{ gap: 6 }}>
                  <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv,.txt" style={{ display: 'none' }} onChange={(e) => parseFile(e.target.files?.[0])} />
                  <a href="/samples/po-sample.csv" download className="btn sm" title="Download sample PO Excel/CSV">Sample</a>
                  <button type="button" className="btn sm icon-action" disabled={busy} aria-label="Upload purchase order Excel" title="Upload purchase order Excel" onClick={() => fileRef.current?.click()}><IcUpload /></button>
                  <button type="button" className="btn sm icon-action" aria-label="Add purchase order row" title="Add purchase order row" onClick={addItem}><IcPlus /></button>
                </div>
              </div>
              {modal.fileNote && <div className="hint mt8" style={{ color: 'var(--green)' }}>{modal.fileNote}</div>}
              <datalist id="sub-codes">{subCodes.map((c) => <option key={c.id} value={c.code}>{c.description}</option>)}</datalist>
              <datalist id="po-products">{products.map((pr) => <option key={pr.id} value={pr.name}>{[pr.code, pr.unit, pr.default_rate].filter(Boolean).join(" · ")}</option>)}</datalist>
              <div className="table-wrap mt8" style={{ maxHeight: 300, overflowY: 'auto' }}>
                <table className="tbl">
                  <thead><tr><th>WBS</th><th>Product / Material</th><th>Unit</th><th className="num">Qty</th><th className="num">Rate</th><th className="num">GST %</th><th className="num">Ret %</th><th className="num">Amount</th><th></th></tr></thead>
                  <tbody>
                    {modal.items.map((it, i) => (
                      <tr key={i}>
                        <td><input className="input sm" style={{ minWidth: 170 }} list="sub-codes" value={it.wbs_code} onChange={(e) => setItem(i, { wbs_code: e.target.value })} onBlur={() => fillDescription(i)} placeholder="PL0001-Bldg-1.1" /></td>
                        <td>
                          <div className="flex" style={{ gap: 4, minWidth: 240 }}>
                            <input className="input sm" list="po-products" style={{ flex: 1 }} value={it.description} onChange={(e) => {
                              const val = e.target.value;
                              const prod = products.find((pr) => pr.name === val);
                              setItem(i, prod ? { description: val, unit: prod.unit || it.unit, rate: prod.default_rate ?? it.rate } : { description: val });
                            }} placeholder="Select or type product…" />
                            <button type="button" className="btn xs icon-action" title="Add as new product" aria-label="Add new product" onClick={() => quickAddProduct(i)}><IcPlus /></button>
                          </div>
                        </td>
                        <td><input className="input sm" style={{ width: 70 }} value={it.unit} onChange={(e) => setItem(i, { unit: e.target.value })} /></td>
                        <td><input className="input sm" type="number" style={{ width: 84 }} value={it.quantity} onChange={(e) => setItem(i, { quantity: e.target.value })} /></td>
                        <td><input className="input sm" type="number" style={{ width: 100 }} value={it.rate} onChange={(e) => setItem(i, { rate: e.target.value })} /></td>
                        <td><input className="input sm" type="number" style={{ width: 64 }} value={it.gst_percent} onChange={(e) => setItem(i, { gst_percent: e.target.value })} /></td>
                        <td><input className="input sm" type="number" style={{ width: 64 }} value={it.retention_percent} onChange={(e) => setItem(i, { retention_percent: e.target.value })} /></td>
                        <td className="num strong">{inr(calc(it).amount, false)}</td>
                        <td><button type="button" className="btn xs danger icon-action" aria-label="Remove purchase order row" title="Remove row" onClick={() => removeItem(i)}><IcX /></button></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="mt8" style={{ textAlign: 'right', fontSize: 13 }}>
                <span className="muted">Basic {inr(totals.basic)} • GST {inr(totals.gst)} • Retention −{inr(totals.retention)} • </span>
                <b style={{ fontSize: 16 }}>Total: {inr(totals.basic + totals.gst)}</b>
              </div>
            </div>
            <div className="modal-foot">
              <button className="btn" onClick={() => setModal(null)}>Cancel</button>
              <button className="btn primary" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : 'Save Purchase Order'}</button>
            </div>
          </div>
        </div>
      )}
    </>
  );

  return embedded ? content : <AppShell title="Purchase Orders" crumbs={<><b>Home</b> • Purchase • <b>Purchase Orders</b></>}>{content}</AppShell>;
}
