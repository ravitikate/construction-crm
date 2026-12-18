'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import AppShell from '@/components/AppShell';
import Modal from '@/components/Modal';
import EntityDetailsLink from '@/components/EntityDetailsLink';
import { IcDownload, IcEye } from '@/components/Icons';
import { apiGet, apiPost, apiPostForm } from '@/lib/api';
import { hasPerm, useAuth } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { inr, fmtDate, statusLabel } from '@/lib/format';
import DocumentUploadField from '@/components/DocumentUploadField';
import { appendDocuments } from '@/lib/documents';

const STATUS_PILL = { draft: 'gray', in_approval: 'amber', approved: 'green', rejected: 'red' };

export default function WorkOrderDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const search = useSearchParams();
  const printMode = search?.get('print') === '1';
  const { user } = useAuth();
  const toast = useToast();
  const [wo, setWo] = useState(null);
  const [qtys, setQtys] = useState({});
  const [documents, setDocuments] = useState([]);
  const [busy, setBusy] = useState(false);
  const [closing, setClosing] = useState(false);
  const [closeModal, setCloseModal] = useState(false);
  const [closeQuantities, setCloseQuantities] = useState({});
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
    setCloseModal(true);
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

  const body = (
    <div className="work-order-document">
      <style>{'@page { size: A4 landscape; margin: 10mm; }'}</style>
      <div className="page-head">
        <div>
          <h1 style={{ fontSize: 17 }} className="mono">{wo.order_number}</h1>
          <span className="sub">
            <EntityDetailsLink entity="project" className="hl-link" href={`/projects/${wo.project?.id}`}>{wo.project?.name}</EntityDetailsLink> /{' '}
            <EntityDetailsLink entity="subproject" className="hl-link" href={`/subprojects/${wo.subproject?.id}`}>{wo.subproject?.name}</EntityDetailsLink> • {wo.vendor?.name}
          </span>
        </div>
        <div className="actions">
          <span className={`pill ${wo.status === 'validated' ? 'green' : wo.status === 'closed' ? 'gray' : 'amber'}`}>
            {wo.status === 'validated' ? (isVendor ? 'Approved' : 'Validated') : wo.status === 'closed' ? 'Closed' : 'Draft'}
          </span>
          {hasPerm(user, 'work_orders', 'close') && wo.status === 'validated' && (
            <button className="btn danger" onClick={openCloseModal}>Close Work Order</button>
          )}
          <button className="btn" onClick={() => window.print()} title="Print or save this work order as PDF"><IcDownload /> View / Download PDF</button>
        </div>
      </div>

      <div className="print-only" style={{ marginBottom: 10 }}>
        <div className="strong" style={{ fontSize: 15 }}>WORK ORDER — {wo.order_number}</div>
        <div className="muted" style={{ fontSize: 12 }}>
          {wo.project?.name} / {wo.subproject?.name} • {wo.vendor?.name} • {fmtDate(wo.order_date)} • {wo.status === 'validated' ? 'Validated' : wo.status === 'closed' ? 'Closed' : 'Draft — Not validated'}
        </div>
      </div>

      <div className="card card-pad mb14">
        <div className="form-grid">
          <div><div className="hint">Category</div><b style={{ textTransform: 'capitalize' }}>{wo.category} — {(wo.category_type || '').replace('_', ' + ')}</b></div>
          <div><div className="hint">Billing Company</div><b>{wo.billing_company?.name || '—'}</b></div>
          <div><div className="hint">Order Date</div><b>{fmtDate(wo.order_date)}</b></div>
          <div><div className="hint">Expected Date</div><b>{fmtDate(wo.expected_date)}</b></div>
          <div><div className="hint">Billing Cycle</div><b>{wo.billing_cycle || '—'}</b></div>
          <div><div className="hint">Payment Duration</div><b>{wo.payment_duration || '—'}</b></div>
          <div><div className="hint">Reference No.</div><b>{wo.reference_number || '—'}</b></div>
          <div><div className="hint">Min Billing Limit</div><b>{inr(wo.min_billing_limit)}</b></div>
          <div><div className="hint">WO Value</div><b>{inr(wo.total_amount)}</b></div>
        </div>
      </div>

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
              <table className="tbl wo-budget-table">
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
                    <th className="num">Budget Amount</th>
                    <th className="num">Committed Before This WO</th>
                    <th className="num">This Work Order</th>
                    <th className="num">Balance After This WO</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {budgetWbsSummary.map((row) => (
                    <tr key={row.wbs_code}>
                      <td className="mono strong">{row.wbs_code}</td>
                      <td className="num">{inr(row.budget_amount)}</td>
                      <td className="num">{inr(row.committed_amount)}</td>
                      <td className="num">{inr(row.work_order_amount)}</td>
                      <td className={`num strong ${row.within_budget ? '' : 'wbs-validation-error'}`}>
                        {row.balance_amount >= 0
                          ? `${inr(row.balance_amount)} remaining`
                          : `Exceeded by ${inr(Math.abs(row.balance_amount))}`}
                      </td>
                      <td>
                        <span className={`pill ${row.within_budget ? 'green' : 'red'}`}>
                          {row.within_budget ? 'Within budget' : 'Over budget'}
                        </span>
                      </td>
                    </tr>
                  ))}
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
          <h3 className="card-title">{isVendor ? (wo.status === 'closed' ? 'Work Order Closed' : 'Create Abstract — enter quantities executed') : 'BOQ Items'}</h3>
          <div className="card-sub">{isVendor && wo.status === 'closed' ? 'This work order is closed. New abstracts cannot be created.' : 'Quantity entered is checked against the remaining BOQ quantity (approved + pending bills considered)'}</div>
        </div>
        <div className="table-wrap">
          <table className="tbl wo-boq-table">
            <colgroup>
              <col style={{ width: '19%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '6%' }} />
              <col style={{ width: '5%' }} />
              <col style={{ width: '5%' }} />
              <col style={{ width: '6%' }} />
              <col style={{ width: '8%' }} />
              <col style={{ width: '8%' }} />
              <col style={{ width: '6%' }} />
              <col style={{ width: '13%' }} />
              <col style={{ width: '14%' }} />
            </colgroup>
            <thead>
              <tr>
                <th>Description</th><th>WBS</th>
                <th className="num">BOQ Qty</th><th className="num">Approved</th><th className="num">Pending</th><th className="num">Remaining</th>
                <th style={{ width: 110 }}>Quantity</th><th className="num">Unit Price</th><th className="num">GST %</th><th className="num">Basic Amount</th><th className="num">Total</th>
              </tr>
            </thead>
            <tbody>
              {wo.items.map((it) => {
                const q = Number(qtys[it.id] || 0);
                const basic = q * Number(it.rate);
                const total = basic + (basic * Number(it.gst_percent)) / 100;
                const over = q > it.remaining_qty + 0.0001;
                return (
                  <tr key={it.id} style={{ opacity: it.remaining_qty <= 0 ? 0.45 : 1 }}>
                    <td style={{ maxWidth: 320 }}><span className="strong">{it.description}</span></td>
                    <td className="mono">{it.wbs_code || '—'}</td>
                    <td className="num">{Number(it.quantity).toLocaleString()} <span className="muted">({it.unit})</span></td>
                    <td className="num" style={{ color: 'var(--green)' }}>{it.approved_qty}</td>
                    <td className="num" style={{ color: 'var(--amber)' }}>{it.pending_qty}</td>
                    <td className="num strong">{it.remaining_qty}</td>
                    <td>
                      <input className="input sm" type="number" min="0" step="0.001" placeholder="0"
                        disabled={!isVendor || wo.status !== 'validated' || it.remaining_qty <= 0}
                        style={over ? { borderColor: 'var(--red)', background: 'var(--red-soft)' } : {}}
                        value={qtys[it.id] ?? ''}
                        onChange={(e) => setQtys({ ...qtys, [it.id]: e.target.value })} />
                      {over && <div style={{ color: 'var(--red)', fontSize: 11 }}>max {it.remaining_qty}</div>}
                    </td>
                    <td className="num">{inr(it.rate, false)} <span className="muted">({it.unit})</span></td>
                    <td className="num">{Number(it.gst_percent)}%</td>
                    <td className="num">{inr(basic, false)}</td>
                    <td className="num strong">{inr(total, false)}</td>
                  </tr>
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
          <div className="card-pad flex-between" style={{ borderTop: '1px solid var(--border)', background: '#fbfcfe', borderRadius: '0 0 8px 8px' }}>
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
              <button className="btn primary mt8" disabled={busy || calc.count === 0} onClick={submitBill}>
                {busy ? <span className="spinner" /> : 'Create Abstract'}
              </button>
            </div>
          </div>
        )}
      </div>

      {wo.abstracts?.length > 0 && (
        <div className="card mt14">
          <div className="card-pad" style={{ paddingBottom: 6 }}><h3 className="card-title">Abstract bills on this work order</h3></div>
          <div className="table-wrap">
            <table className="tbl wo-abstract-table">
              <thead><tr><th>RA Bill</th><th>Abstract No.</th><th>Date</th><th className="num">Gross</th><th className="num">Net Payable</th><th>Status</th><th></th></tr></thead>
              <tbody>
                {wo.abstracts.map((b) => (
                  <tr key={b.id}>
                    <td className="strong">RA-{b.ra_no}</td>
                    <td className="mono">{b.abstract_number}</td>
                    <td>{fmtDate(b.bill_date)}</td>
                    <td className="num">{inr(b.gross_amount)}</td>
                    <td className="num strong">{inr(b.net_payable)}</td>
                    <td><span className={`pill ${STATUS_PILL[b.status]}`}>{statusLabel[b.status]}</span></td>
                    <td><button type="button" className="btn xs primary icon-action" aria-label="Open bill" title="Open bill details" onClick={() => router.push(`/bills/${b.id}`)}><IcEye /></button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );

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
      <p className="muted">Review the final executed quantities before closing. Final quantities cannot be below approved abstract quantities or above the work order quantities.</p>
      <div className="table-wrap">
        <table className="tbl">
          <thead><tr><th>WBS</th><th>Description</th><th className="num">Ordered Qty</th><th className="num">Approved Qty</th><th className="num">Remaining Qty</th><th style={{ width: 150 }}>Final Executed Qty</th><th className="num">Unused Amount</th></tr></thead>
          <tbody>
            {wo.items.map((item) => {
              const quantity = Number(closeQuantities[item.id] || 0);
              const usedAmount = Math.round(quantity * Number(item.rate) * 100) / 100;
              return (
                <tr key={item.id}>
                  <td className="mono">{item.wbs_code || '—'}</td>
                  <td>{item.description}</td>
                  <td className="num">{Number(item.quantity).toLocaleString()} {item.unit || ''}</td>
                  <td className="num">{Number(item.approved_qty).toLocaleString()} {item.unit || ''}</td>
                  <td className="num">{Number(item.remaining_qty).toLocaleString()} {item.unit || ''}</td>
                  <td>
                    <input
                      className="input sm"
                      type="number"
                      min={item.approved_qty}
                      max={item.quantity}
                      step="0.001"
                      value={closeQuantities[item.id] ?? ''}
                      onChange={(event) => setCloseQuantities((current) => ({ ...current, [item.id]: event.target.value }))}
                      aria-label={`Final executed quantity for ${item.description}`}
                    />
                  </td>
                  <td className="num">{inr(Math.max(0, Number(item.amount) - usedAmount), false)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex-between mt8" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="muted">Final used amount / unused amount returned to WBS</span>
        <b>{inr(closeUsedPreview)} / {inr(closeReleasedPreview)}</b>
      </div>
    </Modal>
  );

  if (printMode) return <div style={{ padding: 0, background: '#fff', minHeight: '100vh' }}>{body}</div>;
  return <AppShell title="Work Order" crumbs={<><b>Home</b> • Work Order • <b>{wo.order_number}</b></>}>{body}{closeDialog}</AppShell>;
}
