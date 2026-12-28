'use client';

import { Fragment, useEffect, useState, useCallback } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import AppShell from '@/components/AppShell';
import Modal from '@/components/Modal';
import EntityDetailsLink from '@/components/EntityDetailsLink';
import { useExpandableRows, RowToggle } from '@/components/DataTableControls';
import { IcCheckCircle, IcDownload, IcEdit, IcEye, IcX } from '@/components/Icons';
import { apiGet, apiPatch, apiPost, apiPostForm } from '@/lib/api';
import { confirmAction } from '@/lib/sweet-alert';
import { hasPerm, useAuth } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { inr, fmtDate, statusLabel } from '@/lib/format';
import DocumentUploadField from '@/components/DocumentUploadField';
import { appendDocuments } from '@/lib/documents';
import DateExtensionCard, { isOrderExpectedExpired } from '@/components/DateExtensionCard';

const STATUS_PILL = { draft: 'gray', in_approval: 'amber', approved: 'green', rejected: 'red' };

export default function WorkOrderDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const search = useSearchParams();
  const printMode = search?.get('print') === '1';
  const { user } = useAuth();
  const toast = useToast();
  const boqExp = useExpandableRows();
  const wbsExp = useExpandableRows();
  const absExp = useExpandableRows();
  const closeExp = useExpandableRows();
  const [wo, setWo] = useState(null);
  const [qtys, setQtys] = useState({});
  const [documents, setDocuments] = useState([]);
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const [acting, setActing] = useState(false);
  const [closeModal, setCloseModal] = useState(false);
  const [closeQuantities, setCloseQuantities] = useState({});
  const [closeSearch, setCloseSearch] = useState('');
  const [closeFilter, setCloseFilter] = useState('all'); // 'all' | 'releasing'
  const isVendor = user?.user_type === 'vendor';

  const load = useCallback(async () => {
    try {
      const d = await apiGet(`/work-orders/${id}`);
      setWo(d);
      setQtys({});
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [id, toast]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (wo && printMode) { const t = setTimeout(() => window.print(), 450); return () => clearTimeout(t); }
  }, [wo, printMode]);

  if (!wo) return <AppShell title="Work Order"><div style={{ padding: 40, textAlign: 'center' }}><span className="spinner" /> Loading…</div></AppShell>;

  // Live calc as vendor types quantities
  const calc = wo.items.reduce((acc, it) => {
    const q = Number(qtys[it.id] || 0);
    if (q > 0) {
      const amount = q * Number(it.rate);
      acc.amount += amount;
      acc.gst += (amount * Number(it.gst_percent)) / 100;
      acc.ret += (amount * Number(it.retention_percent)) / 100;
      acc.count += 1;
    }
    return acc;
  }, { amount: 0, gst: 0, ret: 0, count: 0 });
  const gross = calc.amount + calc.gst;
  const budgetWbsSummary = wo.budget_wbs_summary || [];
  const hasWbsBudgetOverrun = budgetWbsSummary.some((row) => !row.within_budget);
  const closeUsedPreview = wo.items.reduce((sum, item) => {
    const quantity = Number(closeQuantities[item.id] || 0);
    return sum + Math.round(quantity * Number(item.rate) * 100) / 100;
  }, 0);
  const closeReleasedPreview = wo.items.reduce((sum, item) => {
    const quantity = Number(closeQuantities[item.id] || 0);
    const usedAmount = Math.round(quantity * Number(item.rate) * 100) / 100;
    return sum + Math.max(0, Number(item.amount) - usedAmount);
  }, 0);
  const invalidCloseQuantities = wo.items.some((item) => {
    const value = closeQuantities[item.id];
    return value === undefined || value === '' || !Number.isFinite(Number(value))
      || Number(value) < Number(item.approved_qty) || Number(value) > Number(item.quantity);
  });

  const openCloseModal = () => {
    setCloseQuantities(Object.fromEntries(wo.items.map((item) => [item.id, String(item.approved_qty || 0)])));
    setCloseSearch('');
    setCloseFilter('all');
    setCloseModal(true);
  };

  const setFinalQtyValue = (item, raw) => {
    setCloseQuantities((current) => ({ ...current, [item.id]: raw }));
  };

  const setReleaseQtyValue = (item, raw) => {
    if (raw === '') {
      setCloseQuantities((current) => ({ ...current, [item.id]: '' }));
      return;
    }
    const rel = Number(raw);
    if (!Number.isFinite(rel)) return;
    const maxRelease = Math.max(0, Number(item.quantity) - Number(item.approved_qty));
    const clampedRel = Math.min(Math.max(0, rel), maxRelease);
    const finalVal = Math.max(Number(item.approved_qty), Math.round((Number(item.quantity) - clampedRel) * 1000) / 1000);
    setCloseQuantities((current) => ({ ...current, [item.id]: String(finalVal) }));
  };

  const closeWorkOrder = async () => {
    setClosing(true);
    try {
      const result = await apiPost(`/work-orders/${wo.id}/close`, {
        items: wo.items.map((item) => ({
          work_order_item_id: item.id,
          executed_quantity: Number(closeQuantities[item.id]),
        })),
      });
      toast(`Work order closed; ${inr(result.released_amount)} returned to the WBS budget.`);
      setCloseModal(false);
      await load();
    } catch (e) { toast(errMsg(e), 'err'); }
    finally { setClosing(false); }
  };

  const submitBill = async () => {
    const items = Object.entries(qtys).filter(([, q]) => Number(q) > 0).map(([k, q]) => ({ work_order_item_id: Number(k), qty: Number(q) }));
    if (items.length === 0) { toast('Enter at least one quantity', 'err'); return; }
    if (documents.some((document) => !document.name.trim())) { toast('Enter a name for each attached document', 'err'); return; }
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append('work_order_id', String(wo.id));
      items.forEach((item, index) => {
        formData.append(`items[${index}][work_order_item_id]`, String(item.work_order_item_id));
        formData.append(`items[${index}][qty]`, String(item.qty));
      });
      appendDocuments(formData, documents);
      const bill = await apiPostForm('/bills', formData);
      toast('Abstract saved as draft — review and submit it for approval');
      router.push(`/bills/${bill.id}`);
    } catch (e) { toast(errMsg(e), 'err'); setBusy(false); }
  };

  const changeStatus = async (nextStatus) => {
    const label = nextStatus === 'validated' ? 'Approve / Validate' : 'Reject';
    if (!(await confirmAction(`${label} work order ${wo.order_number}?`, { confirmText: label, danger: nextStatus === 'rejected' }))) return;
    setActing(true);
    try {
      await apiPatch(`/work-orders/${wo.id}/status`, { status: nextStatus });
      toast(nextStatus === 'validated' ? 'Work order approved' : 'Work order rejected');
      await load();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setActing(false);
    }
  };

  const body = (
    <div className="work-order-document" style={{ minWidth: 0, maxWidth: '100%', overflowX: 'clip' }}>
      <style>{'@page { size: A4 landscape; margin: 10mm; }'}</style>
      <div className="wo-detail-head mb14">
        <div className="wo-detail-title-row">
          <div style={{ minWidth: 0 }}>
            <div className="wo-detail-num-wrap">
              <h1 className="mono wo-detail-num">{wo.order_number}</h1>
              <span className={`pill ${wo.status === 'validated' ? 'green' : wo.status === 'rejected' ? 'red' : wo.status === 'closed' ? 'gray' : 'amber'}`}>
                {wo.status === 'validated' ? (isVendor ? 'Approved' : 'Validated') : wo.status === 'rejected' ? 'Rejected' : wo.status === 'closed' ? 'Closed' : 'Draft'}
              </span>
            </div>
            <div className="sub wo-detail-sub">
              <EntityDetailsLink entity="project" className="hl-link" href={`/projects/${wo.project?.id}`}>{wo.project?.name}</EntityDetailsLink>
              <span> / </span>
              <EntityDetailsLink entity="subproject" className="hl-link" href={`/subprojects/${wo.subproject?.id}`}>{wo.subproject?.name}</EntityDetailsLink>
              <span> • {wo.vendor?.name}</span>
            </div>
          </div>
          <div className="wo-detail-actions">
            {!isVendor && hasPerm(user, 'work_orders', 'validate') && (wo.status === 'draft' || wo.status === 'rejected') && (
              <button className="btn sm green" disabled={acting} onClick={() => changeStatus('validated')}>
                <IcCheckCircle /> Approve
              </button>
            )}
            {!isVendor && hasPerm(user, 'work_orders', 'validate') && wo.status === 'draft' && (
              <button className="btn sm danger" disabled={acting} onClick={() => changeStatus('rejected')}>
                <IcX /> Reject
              </button>
            )}
            {!isVendor && hasPerm(user, 'work_orders', 'edit') && wo.status !== 'closed' && (
              <button className="btn sm" onClick={() => router.push(`/work-orders?edit=${wo.id}`)}>
                <IcEdit /> Edit
              </button>
            )}
            {hasPerm(user, 'work_orders', 'close') && wo.status === 'validated' && (
              <button className="btn sm danger" onClick={openCloseModal}>Close Work Order</button>
            )}
            <button className="btn sm" onClick={() => window.print()} title="Print or save this work order as PDF"><IcDownload /> PDF</button>
          </div>
        </div>
      </div>

      <div className="print-only" style={{ marginBottom: 10 }}>
        <div className="strong" style={{ fontSize: 15 }}>WORK ORDER — {wo.order_number}</div>
        <div className="muted" style={{ fontSize: 12 }}>
          {wo.project?.name} / {wo.subproject?.name} • {wo.vendor?.name} • {fmtDate(wo.order_date)} • {wo.status === 'validated' ? 'Validated' : wo.status === 'closed' ? 'Closed' : 'Draft — Not validated'}
        </div>
      </div>

      <div className="card wo-summary-card mb14">
        <div className="wo-kpi-strip">
          <div className="wo-kpi-item primary">
            <span className="wo-kpi-lbl">WO Value</span>
            <b className="wo-kpi-val">{inr(wo.total_amount)}</b>
          </div>
          <div className="wo-kpi-item">
            <span className="wo-kpi-lbl">Min Billing Limit</span>
            <b className="wo-kpi-val">{inr(wo.min_billing_limit)}</b>
          </div>
          <div className="wo-kpi-item">
            <span className="wo-kpi-lbl">Billing Cycle</span>
            <b className="wo-kpi-val">{wo.billing_cycle || '—'}</b>
          </div>
          <div className="wo-kpi-item">
            <span className="wo-kpi-lbl">Payment Terms</span>
            <b className="wo-kpi-val">{wo.payment_duration || '—'}</b>
          </div>
        </div>
        <div className="detail-kv-grid wo-meta-grid">
          <div className="span-2"><div className="hint">Category</div><b style={{ textTransform: 'capitalize' }}>{wo.category} — {(wo.category_type || '').replace('_', ' + ')}</b></div>
          <div><div className="hint">Order Date</div><b>{fmtDate(wo.order_date)}</b></div>
          <div><div className="hint">Billing Company</div><b>{wo.billing_company?.name || '—'}</b></div>
          <div><div className="hint">Expected Date</div><b>{fmtDate(wo.expected_date)}</b></div>
          <div><div className="hint">Reference No.</div><b className="mono">{wo.reference_number || '—'}</b></div>
        </div>
      </div>

      <DateExtensionCard
        orderType="work_order"
        orderId={wo.id}
        orderNumber={wo.order_number}
        expectedDate={wo.expected_date}
        status={wo.status}
        canReview={!isVendor && (user?.is_admin || hasPerm(user, 'work_orders', 'validate') || hasPerm(user, 'work_orders', 'edit'))}
        onExtended={load}
      />

      {!isVendor && (
        <div className="card mb14 print-area">
          <div className="card-pad" style={{ paddingBottom: 6 }}>
            <div className="flex-between" style={{ gap: 8, flexWrap: 'wrap' }}>
              <h3 className="card-title">Budget WBS Amount Check</h3>
              {budgetWbsSummary.length > 0 && (
                <span className={`pill ${hasWbsBudgetOverrun ? 'red' : 'green'}`}>
                  {hasWbsBudgetOverrun ? 'Exceeds budget' : 'Within budget'}
                </span>
              )}
            </div>
            <div className="card-sub">
              Work order basic amount by budget head. Validated orders and recorded usage on closed orders count toward commitments.
            </div>
          </div>
          {budgetWbsSummary.length > 0 ? (
            <div className="table-wrap">
              <table className="tbl wo-budget-table responsive-tbl">
                <colgroup>
                  <col style={{ width: '18%' }} />
                  <col style={{ width: '16%' }} />
                  <col style={{ width: '20%' }} />
                  <col style={{ width: '16%' }} />
                  <col style={{ width: '19%' }} />
                  <col style={{ width: '11%' }} />
                </colgroup>
                <thead>
                  <tr>
                    <th>Budget WBS Head</th>
                    <th className="num col-extra">Budget Amount</th>
                    <th className="num col-extra">Committed Before This WO</th>
                    <th className="num col-extra">This Work Order</th>
                    <th className="num">Balance After This WO</th>
                    <th className="col-extra">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {budgetWbsSummary.map((row) => {
                    const open = wbsExp.isOpen(row.wbs_code);
                    return (
                      <Fragment key={row.wbs_code}>
                        <tr className={open ? 'row-expanded' : undefined}>
                          <td className="mono strong">
                            <div className="row-primary-cell">
                              <RowToggle open={open} onClick={() => wbsExp.toggle(row.wbs_code)} label={row.wbs_code} />
                              <span>{row.wbs_code}</span>
                            </div>
                          </td>
                          <td className="num col-extra">{inr(row.budget_amount)}</td>
                          <td className="num col-extra">{inr(row.committed_amount)}</td>
                          <td className="num col-extra">{inr(row.work_order_amount)}</td>
                          <td className={`num strong ${row.within_budget ? '' : 'wbs-validation-error'}`}>
                            {row.balance_amount >= 0
                              ? `${inr(row.balance_amount)} remaining`
                              : `Exceeded by ${inr(Math.abs(row.balance_amount))}`}
                          </td>
                          <td className="col-extra">
                            <span className={`pill ${row.within_budget ? 'green' : 'red'}`}>
                              {row.within_budget ? 'Within budget' : 'Over budget'}
                            </span>
                          </td>
                        </tr>
                        {open && (
                          <tr className="row-detail">
                            <td colSpan={6}>
                              <div className="row-detail-grid">
                                <div className="row-detail-item"><span>Budget Amount</span><b>{inr(row.budget_amount)}</b></div>
                                <div className="row-detail-item"><span>Committed Before</span><b>{inr(row.committed_amount)}</b></div>
                                <div className="row-detail-item"><span>This Work Order</span><b>{inr(row.work_order_amount)}</b></div>
                                <div className="row-detail-item"><span>Status</span><span className={`pill ${row.within_budget ? 'green' : 'red'}`}>{row.within_budget ? 'Within budget' : 'Over budget'}</span></div>
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="card-pad muted">No matching budget WBS allocation was found for this work order.</div>
          )}
        </div>
      )}

      <div className="card">
        <div className="card-pad" style={{ paddingBottom: 6 }}>
          <h3 className="card-title">{isVendor ? (wo.status === 'closed' ? 'Work Order Closed' : isOrderExpectedExpired(wo.expected_date) ? 'Expected Date Expired' : 'Create Abstract — enter quantities executed') : 'BOQ Items'}</h3>
          <div className="card-sub">
            {isVendor
              ? (wo.status === 'closed'
                ? 'This work order is closed. New abstracts cannot be created.'
                : isOrderExpectedExpired(wo.expected_date)
                  ? 'This work order has passed its expected date. Request a date extension above and get it approved before creating a new abstract.'
                  : 'Quantity entered is checked against the remaining BOQ quantity (approved + pending bills considered)')
              : 'Work order BOQ items with approved, pending, and remaining quantities.'}
          </div>
        </div>
        <div className="table-wrap">
          <table className="tbl wo-boq-table responsive-tbl">
            <thead>
              <tr>
                <th>Description</th>
                <th className="col-extra">WBS</th>
                <th className="num col-extra">BOQ Qty</th>
                <th className="num col-extra">Approved</th>
                <th className="num col-extra">Pending</th>
                <th className="num col-extra">Remaining</th>
                {isVendor && <th className="col-qty" style={{ width: 110 }}>Quantity</th>}
                <th className="num col-extra">Unit Price</th>
                <th className="num col-extra">GST %</th>
                <th className="num col-extra">Basic Amount</th>
                <th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {wo.items.map((it) => {
                const q = Number(qtys[it.id] || 0);
                const basic = isVendor ? (q * Number(it.rate)) : Number(it.amount || Number(it.quantity) * Number(it.rate));
                const total = basic + (basic * Number(it.gst_percent)) / 100;
                const over = q > it.remaining_qty + 0.0001;
                const open = boqExp.isOpen(it.id);
                const qtyInput = (
                  <>
                    <input className="input sm" type="number" min="0" step="0.001" placeholder="0"
                      disabled={!isVendor || wo.status !== 'validated' || it.remaining_qty <= 0}
                      style={over ? { borderColor: 'var(--red)', background: 'var(--red-soft)' } : {}}
                      value={qtys[it.id] ?? ''}
                      onChange={(e) => setQtys({ ...qtys, [it.id]: e.target.value })} />
                    {over && <div style={{ color: 'var(--red)', fontSize: 11 }}>max {it.remaining_qty}</div>}
                  </>
                );
                return (
                  <Fragment key={it.id}>
                    <tr className={open ? 'row-expanded' : undefined} style={{ opacity: it.remaining_qty <= 0 ? 0.6 : 1 }}>
                      <td>
                        <div className="row-primary-cell">
                          <RowToggle open={open} onClick={() => boqExp.toggle(it.id)} label={it.description || 'BOQ item'} />
                          <span className="strong row-primary-link">{it.description}</span>
                        </div>
                      </td>
                      <td className="mono col-extra">{it.wbs_code || '—'}</td>
                      <td className="num col-extra">{Number(it.quantity).toLocaleString()} <span className="muted">({it.unit})</span></td>
                      <td className="num col-extra" style={{ color: 'var(--green)' }}>{it.approved_qty}</td>
                      <td className="num col-extra" style={{ color: 'var(--amber)' }}>{it.pending_qty}</td>
                      <td className="num strong col-extra">{it.remaining_qty}</td>
                      {isVendor && <td className="col-qty">{qtyInput}</td>}
                      <td className="num col-extra">{inr(it.rate, false)} <span className="muted">({it.unit})</span></td>
                      <td className="num col-extra">{Number(it.gst_percent)}%</td>
                      <td className="num col-extra">{inr(basic, false)}</td>
                      <td className="num strong">{inr(total, false)}</td>
                    </tr>
                    {open && (
                      <tr className="row-detail">
                        <td colSpan={isVendor ? 11 : 10}>
                          <div className="row-detail-grid">
                            <div className="row-detail-item"><span>WBS</span><b className="mono">{it.wbs_code || '—'}</b></div>
                            <div className="row-detail-item"><span>BOQ Qty</span><b>{Number(it.quantity).toLocaleString()} {it.unit ? `(${it.unit})` : ''}</b></div>
                            <div className="row-detail-item"><span>Approved</span><b style={{ color: 'var(--green)' }}>{it.approved_qty}</b></div>
                            <div className="row-detail-item"><span>Pending</span><b style={{ color: 'var(--amber)' }}>{it.pending_qty}</b></div>
                            <div className="row-detail-item"><span>Remaining</span><b>{it.remaining_qty}</b></div>
                            <div className="row-detail-item"><span>Unit Price</span><b>{inr(it.rate, false)} {it.unit ? `(${it.unit})` : ''}</b></div>
                            <div className="row-detail-item"><span>GST %</span><b>{Number(it.gst_percent)}%</b></div>
                            <div className="row-detail-item"><span>Basic Amount</span><b>{inr(basic, false)}</b></div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
        {isVendor && wo.status === 'validated' && (
          <div className="card-pad">
            <DocumentUploadField documents={documents} onChange={setDocuments} disabled={busy} label="Abstract documents" />
          </div>
        )}
        {isVendor && wo.status === 'validated' && (
          <div className="card-pad flex-between" style={{ borderTop: '1px solid var(--border)', background: 'var(--surface-subtle)', borderRadius: '0 0 8px 8px', flexWrap: 'wrap', gap: 12 }}>
            <div className="muted">
              Enter the quantity executed this period. Retention & GST are applied automatically.
              {Number(wo.min_billing_limit) > 0 && (
                <div className="mt8" style={{ color: gross >= Number(wo.min_billing_limit) ? 'var(--green)' : 'var(--amber)', fontWeight: 600 }}>
                  {gross >= Number(wo.min_billing_limit)
                    ? `✓ Above minimum billing limit (${inr(wo.min_billing_limit)})`
                    : `Minimum billing limit is ${inr(wo.min_billing_limit)} — current gross ${inr(gross)}`}
                </div>
              )}
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="muted" style={{ fontSize: 12.5 }}>Basic {inr(calc.amount)} • GST {inr(calc.gst)} • Retention −{inr(calc.ret)}</div>
              <div style={{ fontSize: 17, fontWeight: 800 }}>Gross: {inr(gross)}</div>
              <button className="btn primary mt8" disabled={busy || calc.count === 0 || isOrderExpectedExpired(wo.expected_date)} onClick={submitBill}>
                {busy ? <span className="spinner" /> : isOrderExpectedExpired(wo.expected_date) ? 'Expected Date Expired' : 'Create Abstract'}
              </button>
            </div>
          </div>
        )}
      </div>

      {wo.abstracts?.length > 0 && (
        <div className="card mt14">
          <div className="card-pad" style={{ paddingBottom: 6 }}><h3 className="card-title">Abstract bills on this work order</h3></div>
          <div className="table-wrap">
            <table className="tbl wo-abstract-table responsive-tbl">
              <thead>
                <tr>
                  <th className="col-extra">RA Bill</th>
                  <th>Abstract No.</th>
                  <th className="col-extra">Date</th>
                  <th className="num col-extra">Gross</th>
                  <th className="num">Net Payable</th>
                  <th className="col-extra">Status</th>
                  <th className="col-extra"></th>
                </tr>
              </thead>
              <tbody>
                {wo.abstracts.map((b) => {
                  const open = absExp.isOpen(b.id);
                  return (
                    <Fragment key={b.id}>
                      <tr className={open ? 'row-expanded' : undefined}>
                        <td className="strong col-extra">RA-{b.ra_no}</td>
                        <td className="mono">
                          <div className="row-primary-cell">
                            <RowToggle open={open} onClick={() => absExp.toggle(b.id)} label={b.abstract_number} />
                            <span className="row-primary-link">{b.abstract_number}</span>
                          </div>
                        </td>
                        <td className="col-extra">{fmtDate(b.bill_date)}</td>
                        <td className="num col-extra">{inr(b.gross_amount)}</td>
                        <td className="num strong">{inr(b.net_payable)}</td>
                        <td className="col-extra"><span className={`pill ${STATUS_PILL[b.status]}`}>{statusLabel[b.status]}</span></td>
                        <td className="col-extra"><button type="button" className="btn xs primary icon-action" aria-label="Open bill" title="Open bill details" onClick={() => router.push(`/bills/${b.id}`)}><IcEye /></button></td>
                      </tr>
                      {open && (
                        <tr className="row-detail">
                          <td colSpan={7}>
                            <div className="row-detail-grid">
                              <div className="row-detail-item"><span>RA Bill</span><b>RA-{b.ra_no}</b></div>
                              <div className="row-detail-item"><span>Date</span><b>{fmtDate(b.bill_date)}</b></div>
                              <div className="row-detail-item"><span>Gross</span><b>{inr(b.gross_amount)}</b></div>
                              <div className="row-detail-item"><span>Status</span><span className={`pill ${STATUS_PILL[b.status]}`}>{statusLabel[b.status]}</span></div>
                              <div className="row-detail-item span-2"><span>Action</span><button type="button" className="btn xs primary" onClick={() => router.push(`/bills/${b.id}`)}>Open bill</button></div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );

  const closeQuery = closeSearch.trim().toLowerCase();
  const closeFilteredItems = wo.items.filter((item) => {
    if (closeFilter === 'releasing') {
      const q = Number(closeQuantities[item.id] || 0);
      if (Number(item.quantity) - q <= 0.0001) return false;
    }
    if (!closeQuery) return true;
    return `${item.wbs_code || ''} ${item.description || ''}`.toLowerCase().includes(closeQuery);
  });

  const closeDialog = closeModal && (
    <Modal
      title={`Close Work Order — ${wo.order_number}`}
      onClose={() => !closing && setCloseModal(false)}
      size="lg"
      footer={(
        <>
          <button className="btn" onClick={() => setCloseModal(false)} disabled={closing}>Cancel</button>
          <button className="btn danger" onClick={closeWorkOrder} disabled={closing || invalidCloseQuantities}>
            {closing ? <span className="spinner" /> : 'Close and Release Balance'}
          </button>
        </>
      )}
    >
      <p className="muted" style={{ marginTop: 0, marginBottom: 10, fontSize: 12.5 }}>
        Enter the <b>Release Qty</b> (remaining quantity to return to WBS) for each item.
      </p>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 10 }}>
        <input
          className="input sm"
          style={{ flex: '1 1 180px', minWidth: 140 }}
          placeholder="Search WBS or description…"
          value={closeSearch}
          onChange={(e) => setCloseSearch(e.target.value)}
        />
        <select className="input sm" style={{ width: 'auto' }} value={closeFilter} onChange={(e) => setCloseFilter(e.target.value)}>
          <option value="all">All ({wo.items.length})</option>
          <option value="releasing">Releasing &gt; 0</option>
        </select>
      </div>

      <div className="table-wrap" style={{ maxHeight: '48vh', overflowY: 'auto' }}>
        <table className="tbl responsive-tbl">
          <thead>
            <tr>
              <th className="col-extra">WBS</th>
              <th>Item</th>
              <th className="num col-extra">Ordered</th>
              <th className="num col-extra">Approved</th>
              <th className="col-qty" style={{ width: 130 }}>Release Qty</th>
              <th className="num col-extra">Unused Amt</th>
            </tr>
          </thead>
          <tbody>
            {closeFilteredItems.map((item) => {
              const quantity = Number(closeQuantities[item.id] || 0);
              const maxRelease = Math.max(0, Math.round((Number(item.quantity) - Number(item.approved_qty)) * 1000) / 1000);
              const releaseQty = Math.max(0, Math.round((Number(item.quantity) - quantity) * 1000) / 1000);
              const usedAmount = Math.round(quantity * Number(item.rate) * 100) / 100;
              const unusedAmount = Math.max(0, Number(item.amount) - usedAmount);
              const open = closeExp.isOpen(item.id);
              return (
                <Fragment key={item.id}>
                  <tr className={open ? 'row-expanded' : undefined}>
                    <td className="mono col-extra">{item.wbs_code || '—'}</td>
                    <td>
                      <div className="row-lead">
                        <RowToggle open={open} onClick={() => closeExp.toggle(item.id)} label={item.description} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, fontSize: 12.5 }}>{item.description}</div>
                          <div className="mono muted" style={{ fontSize: 11 }}>{item.wbs_code || '—'}</div>
                        </div>
                      </div>
                    </td>
                    <td className="num col-extra">{Number(item.quantity).toLocaleString()} {item.unit || ''}</td>
                    <td className="num col-extra">{Number(item.approved_qty).toLocaleString()} {item.unit || ''}</td>
                    <td className="col-qty">
                      <input
                        className="input sm"
                        type="number"
                        min={0}
                        max={maxRelease}
                        step="0.001"
                        value={closeQuantities[item.id] === '' ? '' : releaseQty}
                        onChange={(e) => setReleaseQtyValue(item, e.target.value)}
                        aria-label={`Release quantity for ${item.description}`}
                      />
                    </td>
                    <td className="num col-extra">{inr(unusedAmount, false)}</td>
                  </tr>
                  {open && (
                    <tr className="row-detail">
                      <td colSpan={6}>
                        <div className="row-detail-grid">
                          <div className="row-detail-item"><span>Ordered Qty</span><b>{Number(item.quantity).toLocaleString()} {item.unit || ''}</b></div>
                          <div className="row-detail-item"><span>Approved Qty</span><b>{Number(item.approved_qty).toLocaleString()} {item.unit || ''}</b></div>
                          <div className="row-detail-item"><span>Max Release</span><b>{maxRelease.toLocaleString()} {item.unit || ''}</b></div>
                          <div className="row-detail-item"><span>Unused Amount</span><b>{inr(unusedAmount)}</b></div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {closeFilteredItems.length === 0 && (
              <tr><td colSpan={6}><div className="empty">No matching items</div></td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="sum-strip mt8" style={{ justifyContent: 'space-between', padding: '8px 12px' }}>
        <div><div className="k">Final Used Amount</div><div className="v">{inr(closeUsedPreview)}</div></div>
        <div style={{ textAlign: 'right' }}><div className="k">Unused Returned to WBS</div><div className="v" style={{ color: 'var(--primary)' }}>{inr(closeReleasedPreview)}</div></div>
      </div>
    </Modal>
  );

  if (printMode) return <div style={{ padding: 0, background: '#fff', minHeight: '100vh' }}>{body}</div>;
  return <AppShell title="Work Order" crumbs={<><b>Home</b> • Work Order • <b>{wo.order_number}</b></>}>{body}{closeDialog}</AppShell>;
}
