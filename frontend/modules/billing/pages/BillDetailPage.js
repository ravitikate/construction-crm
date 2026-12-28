'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { Fragment, useEffect, useRef, useState, useCallback } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import Topsheet from '@/components/Topsheet';
import EmbeddedTaxBillPanel from '@/components/EmbeddedTaxBillPanel';
import { useExpandableRows, RowToggle } from '@/components/DataTableControls';
import { apiDelete, apiDownload, apiGet, apiPost, apiPostForm } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { inr, fmtDate, fmtDateTime, statusLabel } from '@/lib/format';
import { useOptions } from '@/lib/options';
import { confirmAction } from '@/lib/sweet-alert';
import { IcHourglass, IcCheckCircle, IcXCircle, IcAlert, IcSend, IcDownload, IcChat } from '@/components/Icons';
import { IcEdit, IcPlus, IcRefresh, IcTrash } from '@/components/Icons';
import DocumentUploadField from '@/components/DocumentUploadField';
import { appendDocuments } from '@/lib/documents';

const STATUS_PILL = { draft: 'gray', in_approval: 'amber', approved: 'green', rejected: 'red' };

const STANDARD_HEADS = [
  ['steel', 'Steel'], ['cement', 'Cement'], ['electricity', 'Electricity'], ['other', 'Other Debits'],
  ['safety_debit', 'Safety Debit'], ['quality_debit', 'Quality Debit'], ['housekeeping', 'Housekeeping'], ['poor_performance', 'Poor Performance'],
];
const STANDARD_HEAD_FIELDS = new Map([
  ['steel', 'steel'], ['cement', 'cement'], ['electricity', 'electricity'],
  ['other', 'other'], ['other debits', 'other'],
  ['safety', 'safety_debit'], ['safety debit', 'safety_debit'],
  ['quality', 'quality_debit'], ['quality debit', 'quality_debit'],
  ['housekeeping', 'housekeeping'], ['poor performance', 'poor_performance'],
]);
const normalizeHead = (label) => String(label || '').trim().toLowerCase().replace(/[_-]+/g, ' ').replace(/\s+/g, ' ');

const emptyDebit = () => ({
  reason: '', hold_bill_amount: '', advance_recovery: '', steel: '', cement: '', electricity: '', other: '',
  safety_debit: '', quality_debit: '', housekeeping: '', poor_performance: '',
  stage_description: '', bill_description: '', lines: [],
});

const num = (v) => Number(v) || 0;
const wordCount = (s) => (String(s || '').trim() ? String(s).trim().split(/\s+/).length : 0);
const clampWords = (s, max = 14) => { const w = String(s).split(/\s+/); return w.length <= max ? s : w.slice(0, max).join(' '); };

function LimitArea({ value, onChange, placeholder, readOnly = false }) {
  const wc = wordCount(value);
  return (
    <>
      <textarea
        className="input"
        rows={2}
        style={{ minHeight: 58, resize: readOnly ? 'none' : 'vertical', opacity: readOnly ? 0.78 : 1 }}
        placeholder={placeholder}
        value={value}
        readOnly={readOnly}
        disabled={readOnly}
        onChange={(e) => onChange(clampWords(e.target.value))}
      />
      {!readOnly && (
        <div className="mt4" style={{ fontSize: 11, color: wc >= 14 ? 'var(--red)' : 'var(--muted)' }}>
          {wc}/14 words max
        </div>
      )}
    </>
  );
}

function MoneyInput({ value, onChange, placeholder = '0.00', readOnly = false }) {
  return (
    <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
      <span style={{ position: 'absolute', left: 10, fontSize: 12.5, color: 'var(--muted)', pointerEvents: 'none', fontWeight: 600 }}>₹</span>
      <input
        className="input"
        type="number"
        min="0"
        step="0.01"
        placeholder={placeholder}
        value={value}
        readOnly={readOnly}
        disabled={readOnly}
        onChange={onChange}
        style={{ paddingLeft: 24, fontVariantNumeric: 'tabular-nums', height: 36, fontSize: 13, opacity: readOnly ? 0.78 : 1 }}
      />
    </div>
  );
}

function BillItemsTable({ bill }) {
  const exp = useExpandableRows();
  if (!bill.items?.length) return <div className="empty">No abstract items have been added to this Bill.</div>;

  return (
    <div className="table-wrap">
      <table className="tbl responsive-tbl">
        <thead>
          <tr>
            <th className="col-extra">Sr</th>
            <th className="col-extra">WBS</th>
            <th>Description</th>
            <th className="col-extra">Unit</th>
            <th className="num col-extra">BOQ Qty</th>
            <th className="num col-extra">Prev Qty</th>
            <th className="num col-extra">This Bill Qty</th>
            <th className="num col-extra">Rate</th>
            <th className="num col-extra">Amount</th>
            <th className="num col-extra">GST</th>
            <th className="num col-extra">Retention</th>
            <th className="num">Total</th>
          </tr>
        </thead>
        <tbody>
          {bill.items.map((item) => {
            const open = exp.isOpen(item.id);
            return (
              <Fragment key={item.id}>
                <tr className={open ? 'row-expanded' : undefined}>
                  <td className="muted col-extra">{item.sr_no}</td>
                  <td className="mono col-extra" style={{ fontSize: 12 }}>{item.wbs_code || '—'}</td>
                  <td>
                    <div className="row-primary-cell">
                      <RowToggle open={open} onClick={() => exp.toggle(item.id)} label={item.description || `Item ${item.sr_no}`} />
                      <span className="strong row-primary-link">{item.description}</span>
                    </div>
                  </td>
                  <td className="col-extra">{item.unit || '—'}</td>
                  <td className="num col-extra">{Number(item.boq_qty).toLocaleString()}</td>
                  <td className="num muted col-extra">{item.prev_qty}</td>
                  <td className="num strong col-extra" style={{ color: 'var(--primary)' }}>{item.qty}</td>
                  <td className="num col-extra">{inr(item.rate, false)}</td>
                  <td className="num col-extra">{inr(item.amount, false)}</td>
                  <td className="num col-extra">{inr(item.gst_amount, false)} <span className="muted">({item.gst_percent}%)</span></td>
                  <td className="num col-extra">−{inr(item.retention_amount, false)} <span className="muted">({item.retention_percent}%)</span></td>
                  <td className="num strong">{inr(item.total, false)}</td>
                </tr>
                {open && (
                  <tr className="row-detail">
                    <td colSpan={12}>
                      <div className="row-detail-grid">
                        <div className="row-detail-item"><span>WBS</span><b className="mono">{item.wbs_code || '—'}</b></div>
                        <div className="row-detail-item"><span>Unit</span><b>{item.unit || '—'}</b></div>
                        <div className="row-detail-item"><span>BOQ Qty</span><b>{Number(item.boq_qty).toLocaleString()}</b></div>
                        <div className="row-detail-item"><span>Prev Qty</span><b>{item.prev_qty}</b></div>
                        <div className="row-detail-item"><span>This Bill Qty</span><b style={{ color: 'var(--primary)' }}>{item.qty}</b></div>
                        <div className="row-detail-item"><span>Rate</span><b>{inr(item.rate, false)}</b></div>
                        <div className="row-detail-item"><span>Amount</span><b>{inr(item.amount, false)}</b></div>
                        <div className="row-detail-item"><span>GST</span><b>{inr(item.gst_amount, false)} ({item.gst_percent}%)</b></div>
                        <div className="row-detail-item"><span>Retention</span><b>−{inr(item.retention_amount, false)} ({item.retention_percent}%)</b></div>
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
        <tfoot>
          <tr style={{ background: 'var(--surface-muted)' }}>
            <td className="col-extra" colSpan={7} />
            <td className="strong">Totals</td>
            <td className="num strong col-extra">{inr(bill.total_amount, false)}</td>
            <td className="num strong col-extra">{inr(bill.gst_amount, false)}</td>
            <td className="num strong col-extra">−{inr(bill.retention_amount, false)}</td>
            <td className="num strong">{inr(bill.total_amount + bill.gst_amount - bill.retention_amount, false)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export default function BillDetailPage() {
  const { id } = useParams();
  const search = useSearchParams();
  const { user } = useAuth();
  const toast = useToast();
  const options = useOptions();
  const [bill, setBill] = useState(null);
  const [taxBill, setTaxBill] = useState(null);
  const [showTaxReject, setShowTaxReject] = useState(false);
  const [taxRejectReason, setTaxRejectReason] = useState('');
  const [tab, setTab] = useState(search?.get('tab') === 'chat' ? 'thread' : search?.get('tab') === 'approvals' ? 'abstract' : 'abstract');
  const defaultTabApplied = useRef(false);
  const [ts, setTs] = useState(null);
  const [tsLoading, setTsLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [remarks, setRemarks] = useState('');
  const [msg, setMsg] = useState('');
  const [msgKind, setMsgKind] = useState('message');
  const [showDebit, setShowDebit] = useState(false);
  const [debit, setDebit] = useState(emptyDebit());
  const [showInv, setShowInv] = useState(false);
  const [inv, setInv] = useState({ invoice_number: '', invoice_date: new Date().toISOString().slice(0, 10) });
  const [invoiceDocuments, setInvoiceDocuments] = useState([]);
  const [downloadingDocumentId, setDownloadingDocumentId] = useState(null);
  const [showPay, setShowPay] = useState(false);
  const [payType, setPayType] = useState('full'); // 'full' | 'partial'
  const [pay, setPay] = useState({ payment_date: new Date().toISOString().slice(0, 10), amount: '', mode: 'bank', utr: '', remarks: '' });
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [showAllMessages, setShowAllMessages] = useState(false);
  const printMode = search?.get('print') === '1';
  const debitParam = search?.get('debit') === '1';
  const payParam = search?.get('pay') === '1';

  const load = useCallback(async () => {
    try { setBill(await apiGet(`/bills/${id}`)); } catch (e) { toast(errMsg(e), 'err'); }
  }, [id, toast]);

  useEffect(() => { load(); }, [load]);

  // Real-time silent polling for new messages/observations without page refresh.
  useEffect(() => {
    if (!id || !bill?.can?.observe) return undefined;
    const interval = setInterval(async () => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      try {
        const fresh = await apiGet(`/bills/${id}`, { silent: true });
        setBill((prev) => {
          if (!prev) return fresh;
          const prevCount = prev.messages?.length || 0;
          const nextCount = fresh.messages?.length || 0;
          const prevLast = prev.messages?.[prevCount - 1]?.id;
          const nextLast = fresh.messages?.[nextCount - 1]?.id;
          if (prevCount === nextCount && prevLast === nextLast && prev.status === fresh.status) {
            return prev;
          }
          return fresh;
        });
      } catch { /* ignore transient polling errors */ }
    }, 4000);
    return () => clearInterval(interval);
  }, [id, bill?.can?.observe]);

  useEffect(() => {
    if (bill && tab === 'thread' && !bill.can?.observe) setTab('abstract');
  }, [bill, tab]);

  useEffect(() => {
    if (!bill || defaultTabApplied.current) return;
    defaultTabApplied.current = true;
    if (!search?.get('tab') && (bill.tax_bill || ['abstract_approved', 'bill_in_approval', 'approved'].includes(bill.status))) {
      setTab('bill');
    }
  }, [bill, search]);

  const loadTaxBill = useCallback(async (tbId) => {
    if (!tbId) { setTaxBill(null); return; }
    try { setTaxBill(await apiGet(`/tax-bills/${tbId}`, { silent: true })); }
    catch { setTaxBill(null); }
  }, []);

  useEffect(() => {
    loadTaxBill(bill?.tax_bill?.id);
  }, [bill?.tax_bill?.id, loadTaxBill]);

  const actTaxBill = async (decision, reason = '') => {
    if (!taxBill) return;
    const level = taxBill.action_level || taxBill.current_level;
    if (decision === 'approve' && !(await confirmAction(`Approve Bill ${taxBill.bill_number} at Level ${level}?`, { confirmText: 'Approve Bill' }))) return;
    setBusy(true);
    try {
      const updated = await apiPost(`/tax-bills/${taxBill.id}/act`, { decision, remarks: reason });
      setTaxBill(updated);
      setShowTaxReject(false);
      setTaxRejectReason('');
      toast(
        decision === 'approve'
          ? updated.status === 'approved'
            ? 'Bill approved — sent to Accounts for payment'
            : `Bill approved at Level ${level}`
          : updated.status === 'returned_to_vendor'
            ? 'Bill returned to vendor for correction'
            : 'Bill returned to Level 1'
      );
      await load();
    } catch (e) { toast(errMsg(e), 'err'); }
    finally { setBusy(false); }
  };

  const loadTs = useCallback(async (quiet = false) => {
    if (!quiet) setTsLoading(true);
    try { setTs(await apiGet(`/bills/${id}/topsheet`)); } catch (e) { toast(errMsg(e), 'err'); } finally { setTsLoading(false); }
  }, [id, toast]);

  useEffect(() => {
    if ((tab === 'topsheet' || printMode) && !ts) loadTs();
  }, [tab, ts, loadTs, printMode]);

  // Deep links from the bills list / accounts queue: ?debit=1 opens debit popup, ?pay=1 opens payment popup.
  useEffect(() => {
    if (!bill) return;
    if (debitParam && (bill.can?.debit || bill.debit_note) && !showDebit) { openDebit(); }
    if (payParam && bill.can?.payment && !showPay) {
      const paid = (bill.payments || []).reduce((s, p) => s + num(p.amount), 0);
      const balance = Math.max(0, num(bill.net_payable) - paid);
      setPay((prev) => ({ ...prev, amount: balance > 0 ? balance.toFixed(2) : '' }));
      setShowPay(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bill, debitParam, payParam]);

  useEffect(() => {
    if (printMode && bill && ts) {
      const t = setTimeout(() => window.print(), 450);
      return () => clearTimeout(t);
    }
  }, [printMode, bill, ts]);

  if (!bill) return <AppShell title="Bill"><div style={{ padding: 40, textAlign: 'center' }}><span className="spinner" /> Loading…</div></AppShell>;

  const openDebit = () => {
    const d = bill.debit_note || {};
    const custom = (d.lines || []).map((l) => ({ head: l.head, amount: l.amount }));
    setDebit({
      ...emptyDebit(),
      reason: d.reason || '',
      hold_bill_amount: d.hold_bill_amount || '', advance_recovery: d.advance_recovery || '',
      steel: d.steel || '', cement: d.cement || '', electricity: d.electricity || '', other: d.other || '',
      safety_debit: d.safety_debit || '', quality_debit: d.quality_debit || '', housekeeping: d.housekeeping || '',
      poor_performance: d.poor_performance || '',
      stage_description: d.stage_description || '', bill_description: d.bill_description || '',
      lines: custom,
    });
    setShowDebit(true);
  };

  // Print mode → bare top sheet that the browser can save as PDF.
  if (printMode) {
    return (
      <div style={{ padding: 24, background: '#fff', minHeight: '100vh' }}>
        {ts ? <Topsheet ts={ts} /> : <div style={{ padding: 60, textAlign: 'center' }}><span className="spinner" /> Building top sheet…</div>}
      </div>
    );
  }

  const act = async (decision, reasonText = '') => {
    if (decision === 'approve' && !(await confirmAction(`Approve abstract ${bill.abstract_number}?`, { confirmText: 'Approve Abstract' }))) return;
    if (decision === 'reject' && !(await confirmAction(`Reject abstract ${bill.abstract_number}? The vendor will be notified with the rejection reason.`, { confirmText: 'Reject Abstract', danger: true }))) return;
    setBusy(true);
    try {
      const d = await apiPost(`/bills/${id}/act`, { decision, remarks: reasonText || remarks });
      setBill(d); setRemarks(''); setShowReject(false); setRejectReason('');
      toast(decision === 'approve'
        ? 'Abstract approved — the vendor can submit the tax invoice'
        : 'Abstract rejected — the vendor has been notified with your reason');
      if (tab === 'topsheet') loadTs(true);
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const submit = async () => {
    if (!(await confirmAction('Submit this abstract for approval?', { confirmText: 'Submit' }))) return;
    setBusy(true);
    try { setBill(await apiPost(`/bills/${id}/submit`)); toast('Submitted for approval — the approver has been notified'); }
    catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const saveDebit = async () => {
    setBusy(true);
    try {
      const payload = { ...debit, lines: debit.lines.filter((l) => l.head && num(l.amount) > 0) };
      setBill(await apiPost(`/bills/${id}/debit-note`, payload));
      setShowDebit(false); toast('Debit details saved — net payable recalculated');
      if (ts) loadTs(true);
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const deleteDebit = async () => {
    if (!(await confirmAction('Delete all debit details from this bill? Net payable will be recalculated.', { confirmText: 'Delete Debit', danger: true }))) return;
    setBusy(true);
    try {
      setBill(await apiDelete(`/bills/${id}/debit-note`));
      setShowDebit(false);
      toast('Debit details deleted — net payable recalculated');
      if (ts) loadTs(true);
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const releaseHold = async (h) => {
    if (!(await confirmAction(`Release hold of ${inr(h.amount)}? This increases net payable.`, { confirmText: 'Release' }))) return;
    setBusy(true);
    try { setBill(await apiPost(`/bills/${id}/holds/${h.id}/release`, {})); toast(`Hold of ${inr(h.amount)} released`); if (ts) loadTs(true); }
    catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const submitInvoice = async () => {
    if (invoiceDocuments.some((document) => !document.name.trim())) { toast('Enter a name for each attached document', 'err'); return; }
    setBusy(true);
    try {
      const formData = new FormData();
      formData.append('invoice_number', inv.invoice_number);
      formData.append('invoice_date', inv.invoice_date);
      appendDocuments(formData, invoiceDocuments);
      await apiPostForm(`/bills/${id}/invoice`, formData);
      setShowInv(false); setInvoiceDocuments([]); toast('Tax invoice submitted'); await load();
    }
    catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const downloadDocument = async (document) => {
    setDownloadingDocumentId(document.id);
    try { await apiDownload(`/bills/${id}/documents/${document.id}`, document.original_name); }
    catch (e) { toast(errMsg(e), 'err'); }
    finally { setDownloadingDocumentId(null); }
  };

  const recordPayment = async () => {
    const amount = payType === 'full' ? balanceDue : num(pay.amount);
    if (amount <= 0) {
      toast('Enter a valid payment amount greater than 0', 'err');
      return;
    }
    if (amount > balanceDue + 0.01) {
      toast(`Payment cannot exceed remaining balance (${inr(balanceDue)})`, 'err');
      return;
    }
    setBusy(true);
    try {
      await apiPost(`/bills/${id}/payments`, { ...pay, amount: amount.toFixed(2) });
      setShowPay(false);
      toast(payType === 'full' ? 'Full payment recorded' : 'Partial payment recorded');
      await load();
    }
    catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const sendMsg = async () => {
    if (!msg.trim()) return;
    try {
      await apiPost(`/bills/${id}/messages`, { body: msg, kind: msgKind });
      setMsg(''); await load();
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const openPayModal = () => {
    const paid = (bill.payments || []).reduce((s, p) => s + num(p.amount), 0);
    const balance = Math.max(0, num(bill.net_payable) - paid);
    setPayType('full');
    setPay({
      payment_date: new Date().toISOString().slice(0, 10),
      amount: balance > 0 ? balance.toFixed(2) : '',
      mode: 'bank',
      utr: '',
    });
    setShowPay(true);
  };

  const can = bill.can || {};
  const canApprove = bill.status === 'in_approval' && can.approve;
  const canReject = bill.status === 'in_approval' && can.reject;
  const canObserve = can.observe;
  const canTopsheet = !!(user?.is_admin || hasPerm(user, 'bills', 'topsheet'));
  const canReleaseHold = !!(user?.is_admin || hasPerm(user, 'bills', 'hold_release'));
  const abstractApproved = ['abstract_approved', 'bill_in_approval', 'approved'].includes(bill.status);
  const totalPaid = Math.max(
    num(bill.paid_amount),
    num(bill.active_payment),
    (bill.payments || []).reduce((s, p) => s + num(p.amount), 0)
  );
  const balanceDue = Math.max(0, num(bill.net_payable) - totalPaid);
  const canRecordPay = can.payment && balanceDue > 0.01;
  const pendingApproval = bill.approvals?.find((a) => a.status === 'pending');
  const obsCount = (bill.messages || []).filter((m) => (m.kind || 'message') === 'observation').length;
  const msgCount = (bill.messages || []).length;

  // Debit heads are configured in Settings → Masters → Debit Details.
  const configuredHeads = options.debit_head || [];
  const standardHeadMap = new Map();
  for (const option of configuredHeads) {
    const key = STANDARD_HEAD_FIELDS.get(normalizeHead(option.label));
    if (key && !standardHeadMap.has(key)) standardHeadMap.set(key, option.label);
  }
  for (const [key, label] of STANDARD_HEADS) {
    if (num(debit[key]) > 0 && !standardHeadMap.has(key)) standardHeadMap.set(key, label);
  }
  const standardHeads = [...standardHeadMap].map(([key, label]) => [key, label]);
  const customHeads = configuredHeads.filter((o) => !STANDARD_HEAD_FIELDS.has(normalizeHead(o.label)));
  const debitTotal = STANDARD_HEADS.reduce((s, [k]) => s + num(debit[k]), 0) + (debit.lines || []).reduce((s, l) => s + num(l.amount), 0);
  const openHolds = (bill.holds || []).filter((h) => !h.released_at);

  const chain = bill.approvals || [];

  return (
    <AppShell title="Bill" crumbs={<><b>Home</b> • <Link className="hl-link" href="/bills">Bills</Link> • <b>RA-{bill.ra_no}</b></>}>
      <div className="page-head">
        <div style={{ minWidth: 0 }}>
          <h1 className="flex" style={{ fontSize: 19, gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <span>RA Bill {bill.ra_no}</span>
            <span className={`pill ${STATUS_PILL[bill.status]}`} style={{ fontSize: 11.5 }}>{statusLabel[bill.status]}</span>
            {bill.status === 'approved' && balanceDue <= 0.01 && (
              <span className="pill green" style={{ fontSize: 11.5 }}>✓ Paid</span>
            )}
          </h1>
          <div className="mono muted" style={{ fontSize: 11.5, marginTop: 2, overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
            {bill.tax_bill?.bill_number || bill.abstract_number}
          </div>
          <span className="sub" style={{ overflowWrap: 'anywhere', wordBreak: 'break-word' }}>
            <Link className="hl-link" href={`/work-orders/${bill.work_order?.id || bill.work_order_id}`}>{bill.work_order?.order_number}</Link> • {bill.work_order?.vendor} • <span style={{ whiteSpace: 'nowrap' }}>{fmtDate(bill.bill_date)}</span>
          </span>
        </div>
        <div className="actions" style={{ gap: 6, flexDirection: 'column', alignItems: 'stretch' }}>
          <div className="bill-actions-row">
            {canApprove && (
              <button type="button" className="btn sm green" disabled={busy} onClick={() => act('approve')}>
                ✓ <span className="tab-label-full">Approve Abstract</span><span className="tab-label-short">Approve</span>
              </button>
            )}
            {canReject && (
              <button type="button" className="btn sm danger-solid" disabled={busy} onClick={() => { setRejectReason(''); setShowReject(true); }}>
                ✕ <span className="tab-label-full">Reject Abstract</span><span className="tab-label-short">Reject</span>
              </button>
            )}
            {taxBill?.can_approve && (
              <button type="button" className="btn sm green" disabled={busy} onClick={() => actTaxBill('approve')}>
                ✓ <span className="tab-label-full">Approve Bill (L{taxBill.action_level || taxBill.current_level})</span><span className="tab-label-short">Approve</span>
              </button>
            )}
            {taxBill?.can_reject && (
              <button type="button" className="btn sm danger-solid" disabled={busy} onClick={() => { setTaxRejectReason(''); setShowTaxReject(true); }}>
                ✕ <span className="tab-label-full">Reject Bill</span><span className="tab-label-short">Reject</span>
              </button>
            )}
            {canObserve && (
              <button
                type="button"
                className="btn sm warning"
                onClick={() => {
                  if (abstractApproved) {
                    setTab('bill');
                    setTimeout(() => {
                      document.getElementById('embedded-bill-chat')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }, 80);
                  } else {
                    setMsgKind('observation');
                    setTab('thread');
                  }
                }}
              >
                <IcChat /> <span className="tab-label-full">Observation</span><span className="tab-label-short">Chat</span>
              </button>
            )}
            {(can.debit || (totalPaid > 0 && bill.debit_note)) && (
              <button type="button" className="btn sm" onClick={openDebit}>
                <IcAlert />{' '}
                <span className="tab-label-full">
                  {totalPaid > 0 || !can.debit ? 'View Debit' : bill.debit_note ? 'Edit Debit' : 'Add Debit'}
                </span>
                <span className="tab-label-short">Debit</span>
              </button>
            )}
            {canRecordPay && (
              <button type="button" className="btn sm green" onClick={openPayModal}>
                ₹ <span className="tab-label-full">Record Payment</span><span className="tab-label-short">Pay</span>
              </button>
            )}
            {canTopsheet && (
              <button type="button" className="btn sm" onClick={() => { window.open(`/bills/${id}?print=1`, '_blank'); }}>
                <IcDownload /> <span className="tab-label-full">Top Sheet PDF</span><span className="tab-label-short">PDF</span>
              </button>
            )}
            {can.edit && <button type="button" className="btn sm" onClick={() => window.location.assign(`/work-orders/${bill.work_order?.id || bill.work_order_id}`)}>Edit</button>}
            {can.submit && <button type="button" className="btn sm primary" disabled={busy} onClick={submit}>{busy ? <span className="spinner" /> : 'Submit'}</button>}
          </div>
        </div>
      </div>

      {/* Work status strip — hidden once a Tax Bill exists since the Bill tab shows the live multi-level approval flow */}
      {chain.length > 0 && !bill.tax_bill && (
        <div className="card card-pad mb14">
          <div className="flex-between" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div>
              <div className="hint" style={{ fontWeight: 700 }}>Work status</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 4 }}>
                {chain.map((a, i) => {
                  const isCurrent = bill.status === 'in_approval' && a.status === 'pending' && (pendingApproval?.id === a.id);
                  return (
                    <span key={a.id || i} className="ws-line" style={{ fontSize: 13 }}>
                      {a.status === 'approved' ? <IcCheckCircle size={15} style={{ color: 'var(--green)' }} />
                        : a.status === 'rejected' ? <IcXCircle size={15} style={{ color: 'var(--red)' }} />
                          : <IcHourglass size={15} style={{ color: 'var(--amber)' }} />}
                      <span style={{ fontWeight: isCurrent ? 800 : 500 }}>{a.approver?.name || `Level ${a.level}`}</span>
                      {isCurrent && <span className="pill amber" style={{ fontSize: 10 }}>current</span>}
                      {a.remarks && <span className="muted" style={{ fontSize: 11.5, fontStyle: 'italic' }}>“{a.remarks}”</span>}
                    </span>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {bill.status === 'rejected' && (
        <div className="card card-pad mb14" style={{ borderLeft: '4px solid var(--red)', background: 'var(--red-soft)' }}>
          <b>This bill was rejected.</b>{' '}
          <span className="muted">Reason: {(chain.find((a) => a.status === 'rejected')?.remarks) || '—'}. Vendor may raise a fresh abstract.</span>
        </div>
      )}
      {bill.tax_bill && tab !== 'bill' && (
        <div
          className="card card-pad mb14"
          style={{
            borderColor: 'color-mix(in srgb, var(--primary) 42%, var(--border))',
            background: 'color-mix(in srgb, var(--primary) 10%, var(--card))',
          }}
        >
          <div className="flex-between" style={{ gap: 10, flexWrap: 'wrap' }}>
            <div style={{ minWidth: 0 }}>
              <div className="strong" style={{ fontSize: 13.5 }}>
                Tax Bill submitted — <span className="mono">{bill.tax_bill.bill_number}</span>
              </div>
              <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                Abstract approval &amp; chat are preserved in the Abstract tab. Switch to the Bill tab for Level 1 → Level 2 → … approval and Bill observations &amp; chat.
              </div>
            </div>
            <button type="button" className="btn sm primary" onClick={() => setTab('bill')}>
              Open Bill Tab →
            </button>
          </div>
        </div>
      )}
      {bill.status === 'abstract_approved' && (!bill.tax_bill || bill.tax_bill.status === 'returned_to_vendor') && (
        <div
          className={`card card-pad mb14 ${bill.tax_bill?.status === 'returned_to_vendor' ? '' : 'abstract-approved-notice'}`}
          style={bill.tax_bill?.status === 'returned_to_vendor'
            ? { borderLeft: '4px solid var(--red)', background: 'var(--red-soft)' }
            : undefined}
        >
          <div className="flex-between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <div>
              {bill.tax_bill?.status === 'returned_to_vendor' ? (
                <>
                  <b style={{ color: 'var(--red)' }}>Returned to Vendor — correction needed</b>{' '}
                  <span className="muted">Update your tax invoice details/documents and resubmit to restart approvals from Level 1.</span>
                </>
              ) : (
                <>
                  <b>Abstract approved ✓</b>{' '}
                  <span className="muted">The vendor can now submit the tax invoice to create a separate Bill for its approval sequence.</span>
                </>
              )}
            </div>
            <div className="flex">
              {can.invoice && (
                <button
                  type="button"
                  className="btn sm primary"
                  aria-label={bill.tax_bill?.status === 'returned_to_vendor' ? 'Resubmit tax invoice' : 'Submit tax invoice'}
                  title={bill.tax_bill?.status === 'returned_to_vendor' ? 'Resubmit tax invoice' : 'Submit tax invoice'}
                  onClick={() => {
                    setInvoiceDocuments([]);
                    if (bill.tax_bill?.status === 'returned_to_vendor') {
                      setInv({
                        invoice_number: bill.tax_bill.invoice_number || '',
                        invoice_date: bill.tax_bill.invoice_date ? String(bill.tax_bill.invoice_date).slice(0, 10) : new Date().toISOString().slice(0, 10),
                      });
                    }
                    setShowInv(true);
                  }}
                >
                  <IcSend /> {bill.tax_bill?.status === 'returned_to_vendor' ? 'Resubmit Tax Invoice' : 'Submit Tax Invoice'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Amount summary */}
      <div className="stat-grid">
        <div className="stat"><div className="lbl">Certified (Basic)</div><div className="val" style={{ fontSize: 17 }}>{inr(bill.total_amount)}</div></div>
        <div className="stat"><div className="lbl">GST</div><div className="val" style={{ fontSize: 17 }}>{inr(bill.gst_amount)}</div></div>
        <div className="stat blue"><div className="lbl">Gross</div><div className="val" style={{ fontSize: 17 }}>{inr(bill.gross_amount)}</div></div>
        <div className="stat amber"><div className="lbl">Retention + Hold</div><div className="val" style={{ fontSize: 17 }}>−{inr(bill.retention_amount + bill.hold_amount)}</div></div>
        <div className="stat red"><div className="lbl">Debit</div><div className="val" style={{ fontSize: 17 }}>−{inr(bill.debit_amount)}</div></div>
        <div className="stat green"><div className="lbl">Net Payable</div><div className="val" style={{ fontSize: 17 }}>{inr(bill.net_payable)}</div></div>
      </div>

      {/* Abstract and Bill are distinct documents (item 23) */}
      <div className="tabs">
        <button className={tab === 'abstract' ? 'on' : ''} onClick={() => setTab('abstract')}>Abstract</button>
        {abstractApproved && (
          <button className={tab === 'bill' ? 'on' : ''} onClick={() => setTab('bill')}>
            <span className="tab-label-full">Bills</span>
            <span className="tab-label-short">Bills</span>
          </button>
        )}
        {canTopsheet && <button className={tab === 'topsheet' ? 'on' : ''} onClick={() => setTab('topsheet')}>Top Sheet</button>}
        {canObserve && !abstractApproved && (
          <button className={tab === 'thread' ? 'on' : ''} onClick={() => setTab('thread')}>
            <span className="tab-label-full">Abstract Chat</span>
            <span className="tab-label-short">Chat</span>
            {msgCount > 0 && <span className="pill blue" style={{ marginLeft: 5, fontSize: 10 }}>{msgCount}</span>}
            {obsCount > 0 && <span className="pill red" style={{ marginLeft: 4, fontSize: 10 }}>{obsCount}</span>}
          </button>
        )}
        <button className={tab === 'timeline' ? 'on' : ''} onClick={() => setTab('timeline')}>Timeline</button>
      </div>

      {tab === 'abstract' && (
        <div className="card card-pad">
          <h3 className="card-title">Abstract — approval document</h3>
          <div className="card-sub">The abstract carries the certification, approval, and complete item quantities for this RA bill.</div>
          <div className="detail-kv-grid" style={{ marginTop: 10 }}>
            <div className="span-2"><div className="hint">Abstract Number</div><b className="mono" style={{ fontSize: 12 }}>{bill.abstract_number}</b></div>
            <div className="span-2"><div className="hint">Work Order</div><b><Link className="hl-link" href={`/work-orders/${bill.work_order?.id || bill.work_order_id}`}>{bill.work_order?.order_number}</Link></b></div>
            <div><div className="hint">RA Number</div><b>{bill.ra_no}</b></div>
            <div><div className="hint">Bill Date</div><b>{fmtDate(bill.bill_date)}</b></div>
            <div><div className="hint">Submitted By</div><b>{bill.submitted_by || '—'}</b></div>
            <div><div className="hint">Submitted At</div><b>{fmtDateTime(bill.submitted_at)}</b></div>
            <div><div className="hint">Current Level</div><b>{bill.current_level || '—'}</b></div>
            <div><div className="hint">Payment status</div><b>{bill.payment_status || (bill.status === 'approved' ? 'Unapproved' : '—')}</b></div>
            <div className="span-2"><div className="hint">Remarks</div><b>{bill.remarks || '—'}</b></div>
          </div>

          <div className="divider" />
          <h3 className="card-title">Abstract items</h3>
          <BillItemsTable bill={bill} />

          <div className="divider" />
          <div className="flex-between" style={{ flexWrap: 'wrap', gap: 10 }}>
            <h3 className="card-title">Approval sequence</h3>
          </div>
          <div className="card-sub">Level 1 → 2 → … Each level is notified automatically and can approve, reject (with reason), raise observations or add a debit note</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
            {chain.map((a) => (
              <div key={a.id} className="card card-pad" style={{ boxShadow: 'none', display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10, borderLeft: `4px solid ${a.status === 'approved' ? 'var(--green)' : a.status === 'rejected' ? 'var(--red)' : a.status === 'skipped' ? 'var(--text-3)' : 'var(--amber)'}` }}>
                <div style={{ minWidth: 44 }}><div className="hint">Level</div><b style={{ fontSize: 17 }}>{a.level}</b></div>
                <div style={{ flex: '1 1 140px', minWidth: 0 }}>
                  <b>{a.approver?.name}</b>
                  <div className="muted" style={{ fontSize: 12, overflowWrap: 'anywhere' }}>{a.approver?.email}</div>
                  {a.remarks && <div style={{ fontSize: 12.5, marginTop: 4, fontStyle: 'italic' }}>“{a.remarks}”</div>}
                </div>
                <div style={{ fontSize: 12, textAlign: 'left' }}>
                  <div className="muted">Due {fmtDateTime(a.due_at)}</div>
                  {a.acted_at && <div>Acted {fmtDateTime(a.acted_at)}</div>}
                </div>
                <span className={`pill ${a.status === 'approved' ? 'green' : a.status === 'rejected' ? 'red' : a.status === 'skipped' ? 'gray' : 'amber'}`}>{a.status}</span>
              </div>
            ))}
            {chain.length === 0 && <div className="empty">Not submitted yet — approvals appear once submitted.</div>}
          </div>

          {bill.debit_note && (
            <>
              <div className="divider" />
              <div className="flex-between">
                <h3 className="card-title">Debit details</h3>
                {can.debit && <button className="btn xs icon-action" aria-label="Edit debit details" title="Edit debit details" onClick={openDebit}><IcEdit /></button>}
              </div>
              <div className="form-grid" style={{ marginTop: 8 }}>
                {[
                  ['Hold Bill Amount', bill.debit_note.hold_bill_amount], ['Advance Recovery', bill.debit_note.advance_recovery],
                  ['Steel', bill.debit_note.steel], ['Cement', bill.debit_note.cement],
                  ['Electricity', bill.debit_note.electricity], ['Other Debits', bill.debit_note.other],
                  ['Safety Debit', bill.debit_note.safety_debit], ['Quality Debit', bill.debit_note.quality_debit],
                  ['Housekeeping', bill.debit_note.housekeeping], ['Poor Performance', bill.debit_note.poor_performance],
                ].map(([lbl, v]) => (
                  <div key={lbl}><div className="hint">{lbl}</div><b>{inr(v || 0)}</b></div>
                ))}
                {(bill.debit_note.lines || []).map((l) => (
                  <div key={l.id || l.head}><div className="hint">{l.head}</div><b>{inr(l.amount)}</b></div>
                ))}
                <div><div className="hint">Debit total</div><b style={{ color: 'var(--red)' }}>{inr(bill.debit_note.total)}</b></div>
                {bill.debit_note.stage_description && <div className="span-2"><div className="hint">Stage Description</div><b>{bill.debit_note.stage_description}</b></div>}
                {bill.debit_note.bill_description && <div className="span-2"><div className="hint">Bill Description</div><b>{bill.debit_note.bill_description}</b></div>}
              </div>
            </>
          )}

          {bill.invoices?.length > 0 && (
            <>
              <div className="divider" />
              <h3 className="card-title">Tax invoices</h3>
              <div className="table-wrap" style={{ marginTop: 8 }}>
                <table className="tbl">
                  <thead><tr><th>Invoice No.</th><th>Date</th><th className="num">Taxable</th><th className="num">GST</th><th className="num">Total</th><th>Status</th></tr></thead>
                  <tbody>
                    {bill.invoices.map((i) => (
                      <tr key={i.id}>
                        <td className="strong">{i.invoice_number}</td>
                        <td>{fmtDate(i.invoice_date)}</td>
                        <td className="num">{inr(i.taxable_amount)}</td>
                        <td className="num">{inr(i.gst_amount)}</td>
                        <td className="num strong">{inr(i.total_amount)}</td>
                        <td><span className="pill blue">{i.status}</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          {(bill.documents?.length > 0 || bill.invoices?.some((invoice) => invoice.documents?.length > 0)) && (
            <div className="card card-pad mt14">
              <h3 className="card-title">Supporting documents</h3>
              {bill.documents?.length > 0 && (
                <div className="mt8">
                  <div className="hint" style={{ fontWeight: 700 }}>Abstract documents</div>
                  {bill.documents.map((document) => (
                    <div className="flex-between mt8" key={document.id}>
                      <span><b>{document.document_name}</b><span className="hint"> · {document.original_name}</span></span>
                      <button type="button" className="btn xs icon-action" disabled={downloadingDocumentId === document.id}
                        aria-label={`Download ${document.document_name}`} title={`Download ${document.document_name}`}
                        onClick={() => downloadDocument(document)}><IcDownload /></button>
                    </div>
                  ))}
                </div>
              )}
              {(bill.invoices || []).filter((invoice) => invoice.documents?.length > 0).map((invoice) => (
                <div className="mt8" key={invoice.id}>
                  <div className="hint" style={{ fontWeight: 700 }}>Tax invoice documents — {invoice.invoice_number}</div>
                  {invoice.documents.map((document) => (
                    <div className="flex-between mt8" key={document.id}>
                      <span><b>{document.document_name}</b><span className="hint"> · {document.original_name}</span></span>
                      <button type="button" className="btn xs icon-action" disabled={downloadingDocumentId === document.id}
                        aria-label={`Download ${document.document_name}`} title={`Download ${document.document_name}`}
                        onClick={() => downloadDocument(document)}><IcDownload /></button>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}

          {abstractApproved && canObserve && (bill.messages || []).length > 0 && (
            <>
              <div className="divider" />
              <div className="flex-between" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
                <h3 className="card-title flex" style={{ gap: 8, alignItems: 'center', margin: 0 }}>
                  <IcChat />
                  <span>Abstract Observations &amp; Chat History</span>
                  <span className="pill gray" style={{ fontSize: 10.5 }}>Archived</span>
                </h3>
                <span className="muted" style={{ fontSize: 12 }}>
                  {(bill.messages || []).length} entr{(bill.messages || []).length === 1 ? 'y' : 'ies'}
                </span>
              </div>
              <div className="chat-thread" style={{ borderRadius: 10, border: '1px solid var(--border)', maxHeight: 320 }}>
                {(bill.messages || []).map((m) => {
                  const mine = Number(m.sender_id) === Number(user?.id);
                  const isObs = (m.kind || 'message') === 'observation';
                  const initials = String(m.sender || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
                  if (isObs) {
                    return (
                      <div key={m.id} className="chat-obs">
                        <div className="chat-obs-head">
                          <span className="pill red" style={{ fontSize: 10 }}>OBSERVATION</span>
                          <b>{m.sender}</b>
                          <span className="pill gray" style={{ fontSize: 9.5, textTransform: 'capitalize' }}>{m.sender_type}</span>
                          <span className="chat-time">{fmtDateTime(m.created_at)}</span>
                        </div>
                        <div className="chat-obs-body">{m.body}</div>
                      </div>
                    );
                  }
                  return (
                    <div key={m.id} className={`chat-row${mine ? ' mine' : ''}`}>
                      {!mine && <span className="chat-avatar">{initials}</span>}
                      <div className={`chat-bubble${mine ? ' mine' : ''}`}>
                        <div className="chat-bubble-meta">
                          <b>{mine ? 'You' : m.sender}</b>
                          {!mine && <span className="pill gray" style={{ fontSize: 9.5, textTransform: 'capitalize' }}>{m.sender_type}</span>}
                          <span className="chat-time">{fmtDateTime(m.created_at)}</span>
                        </div>
                        <div className="chat-bubble-body">{m.body}</div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}

      {tab === 'bill' && (
        <>
          {bill.tax_bill && (
            <EmbeddedTaxBillPanel key={`${bill.tax_bill.id}-${taxBill?.status || ''}-${taxBill?.current_level || ''}`} taxBillId={bill.tax_bill.id} onUpdated={load} hideActions />
          )}
          <div className="card">
            <div className="card-pad" style={{ paddingBottom: 8 }}>
              <h3 className="card-title">RA Bill — measurement &amp; quantities</h3>
              <div className="card-sub">The vendor bill as measured on site — BOQ quantity, previously billed quantity, quantity in this bill and amounts</div>
            </div>
            <BillItemsTable bill={bill} />
          </div>
        </>
      )}

      {tab === 'topsheet' && (
        <div className="card card-pad">
          <div className="flex-between mb14 no-print">
            <div>
              <h3 className="card-title">Auto-generated Top Sheet</h3>
              <div className="card-sub" style={{ margin: 0 }}>Certified / upto previous / current / cumulative — computed from this and prior approved RA bills</div>
            </div>
            <div className="flex" style={{ gap: 6 }}>
              <button type="button" className="btn sm icon-action" aria-label="Recompute top sheet" title="Recompute top sheet" onClick={() => loadTs()}><IcRefresh /></button>
              <button type="button" className="btn sm primary icon-action" aria-label="Download top sheet PDF" title="View / download PDF" onClick={() => window.open(`/bills/${id}?print=1`, '_blank')}><IcDownload /></button>
            </div>
          </div>
          {ts ? <Topsheet ts={ts} /> : <div className="empty">{tsLoading ? <><span className="spinner" /> Building top sheet…</> : 'Top sheet unavailable'}</div>}
        </div>
      )}

      {tab === 'thread' && canObserve && (
        <div className="card chat-card">
          <div className="chat-card-head">
            <div>
              <h3 className="card-title flex" style={{ gap: 8, alignItems: 'center' }}>
                <IcChat />
                <span>Abstract Observations &amp; Chat</span>
                <span className="chat-live-badge" title="Auto-updates every 4 seconds without refresh">
                  <i className="chat-live-dot" /> Live
                </span>
              </h3>
              <div className="card-sub" style={{ marginBottom: 0 }}>
                Separate from Tax Bill chat. Approver and vendor communicate on the Abstract stage here.
              </div>
            </div>
            {bill.messages?.length > 5 && (
              <button className="btn xs" type="button" onClick={() => setShowAllMessages((show) => !show)}>
                {showAllMessages ? 'Show latest 5' : `Details · Show all (${bill.messages.length})`}
              </button>
            )}
          </div>

          <div className="chat-composer">
            <div className="seg chat-mode-seg">
              <button type="button" className={msgKind === 'message' ? 'on' : ''} onClick={() => setMsgKind('message')}>Message</button>
              <button type="button" className={msgKind === 'observation' ? 'on' : ''} onClick={() => setMsgKind('observation')}>Observation</button>
            </div>
            <div className="chat-composer-input-row">
              <input
                className="input"
                placeholder={msgKind === 'observation' ? 'Write a new observation…' : 'Write a message…'}
                value={msg}
                onChange={(e) => setMsg(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && msg.trim() && sendMsg()}
              />
              <button
                type="button"
                className={`btn ${msgKind === 'observation' ? 'warning' : 'primary'}`}
                disabled={!msg.trim()}
                onClick={sendMsg}
              >
                <IcSend /> {msgKind === 'observation' ? 'Add' : 'Send'}
              </button>
            </div>
          </div>

          <div className="chat-thread" style={{ maxHeight: 420, overflowY: 'auto', padding: '14px 16px', gap: 10 }}>
            {(showAllMessages ? bill.messages || [] : (bill.messages || []).slice(0, 5)).map((m) => {
              const mine = Number(m.sender_id) === Number(user?.id);
              const isObs = (m.kind || 'message') === 'observation';
              const initials = String(m.sender || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
              const youInitials = String(user?.name || 'Y').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
              if (isObs) {
                return (
                  <div key={m.id} className={`chat-row${mine ? ' mine' : ''}`} style={{ alignItems: 'flex-end', gap: 8 }}>
                    {!mine && <span className="chat-avatar" style={{ background: 'color-mix(in srgb, var(--red) 18%, var(--card))', color: 'var(--red)' }}>{initials}</span>}
                    <div className="chat-obs" style={{ width: '50%', minWidth: 260, maxWidth: '100%', margin: 0, padding: '10px 14px', borderLeft: '3px solid var(--red)', boxSizing: 'border-box' }}>
                      <div className="chat-obs-head">
                        <span className="pill red" style={{ fontSize: 10 }}>OBSERVATION</span>
                        <b>{mine ? 'You' : m.sender}</b>
                        {!mine && <span className="pill gray" style={{ fontSize: 9.5, textTransform: 'capitalize' }}>{m.sender_type}</span>}
                        <span className="chat-time">{fmtDateTime(m.created_at)}</span>
                      </div>
                      <div className="chat-obs-body" style={{ marginTop: 4 }}>{m.body}</div>
                    </div>
                    {mine && <span className="chat-avatar" style={{ background: 'color-mix(in srgb, var(--red) 18%, var(--card))', color: 'var(--red)' }}>{youInitials}</span>}
                  </div>
                );
              }
              return (
                <div key={m.id} className={`chat-row${mine ? ' mine' : ''}`} style={{ alignItems: 'flex-end', gap: 8 }}>
                  {!mine && <span className="chat-avatar">{initials}</span>}
                  <div className={`chat-bubble${mine ? ' mine' : ''}`} style={{ width: '50%', minWidth: 260, maxWidth: '100%', boxSizing: 'border-box' }}>
                    <div className="chat-bubble-meta">
                      <b>{mine ? 'You' : m.sender}</b>
                      {!mine && <span className="pill gray" style={{ fontSize: 9.5, textTransform: 'capitalize' }}>{m.sender_type}</span>}
                      <span className="chat-time">{fmtDateTime(m.created_at)}</span>
                    </div>
                    <div className="chat-bubble-body">{m.body}</div>
                  </div>
                  {mine && <span className="chat-avatar" style={{ background: 'color-mix(in srgb, var(--primary) 18%, var(--card))', color: 'var(--primary)' }}>{youInitials}</span>}
                </div>
              );
            })}
            {(!bill.messages || bill.messages.length === 0) && (
              <div className="empty" style={{ padding: '28px 16px' }}>
                No observations or messages yet. Start the conversation above.
              </div>
            )}
          </div>

          {bill.messages?.length > 5 && (
            <div style={{ padding: '10px 18px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'center' }}>
              <button className="btn sm" type="button" onClick={() => setShowAllMessages((show) => !show)}>
                {showAllMessages ? 'Show latest 5' : `Details · Show all chat (${bill.messages.length})`}
              </button>
            </div>
          )}
        </div>
      )}

      {tab === 'timeline' && (() => {
        const billEvents = (bill.events || []).map((e) => ({
          key: `ev-${e.id}`,
          action: String(e.action || ''),
          description: e.description || '',
          created_at: e.created_at,
        }));
        const taxBillChatEvents = (taxBill?.messages || []).map((m) => ({
          key: `tb-msg-${m.id}`,
          action: (m.kind || 'message') === 'observation' ? 'bill_observation' : 'bill_message',
          description: `[Bill] ${m.sender || 'Member'}: ${m.body || ''}`,
          created_at: m.created_at,
        }));
        const merged = [...billEvents, ...taxBillChatEvents].sort((a, b) => new Date(b.created_at || 0) - new Date(a.created_at || 0));

        const timelineMeta = (action) => {
          const a = action.toLowerCase();
          if (a.includes('reject') || a.includes('returned_to_vendor') || a.includes('returned')) {
            return { pill: 'red', border: '3px solid var(--red)', bg: 'color-mix(in srgb, var(--red) 8%, transparent)' };
          }
          if (a.includes('approv') || a.includes('validat') || a.includes('paid')) {
            return { pill: 'green', border: '3px solid var(--green)', bg: 'color-mix(in srgb, var(--green) 8%, transparent)' };
          }
          if (a.includes('observation')) {
            return { pill: 'amber', border: '3px solid var(--amber)', bg: 'color-mix(in srgb, var(--amber) 6%, transparent)' };
          }
          if (a.includes('message')) {
            return { pill: 'gray', border: '3px solid transparent', bg: 'transparent' };
          }
          return { pill: 'blue', border: '3px solid var(--primary)', bg: 'transparent' };
        };

        return (
          <div className="card card-pad">
            <h3 className="card-title" style={{ marginBottom: 10 }}>Activity timeline</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {merged.map((e) => {
                const st = timelineMeta(e.action);
                return (
                  <div
                    key={e.key}
                    style={{
                      display: 'flex',
                      gap: 10,
                      flexWrap: 'wrap',
                      alignItems: 'center',
                      padding: '9px 12px',
                      borderRadius: 8,
                      borderLeft: st.border,
                      background: st.bg,
                      borderBottom: '1px dashed var(--border)',
                    }}
                  >
                    <span className={`pill ${st.pill}`} style={{ height: 'fit-content', textTransform: 'capitalize', flexShrink: 0 }}>
                      {e.action.replace(/_/g, ' ')}
                    </span>
                    <div style={{ flex: 1, minWidth: 180 }}>{e.description}</div>
                    <div className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{fmtDateTime(e.created_at)}</div>
                  </div>
                );
              })}
              {merged.length === 0 && <div className="empty">No activity yet</div>}
            </div>
          </div>
        );
      })()}

      {/* ── Debit Details popup — compact, grouped layout with read-only lock after payment ── */}
      {showDebit && (() => {
        const locked = totalPaid > 0 || !can.debit;
        const estNet = Math.max(
          0,
          num(bill.gross_amount) - num(bill.retention_amount) - num(debit.hold_bill_amount) - num(debit.advance_recovery) - debitTotal
        );
        return (
          <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setShowDebit(false)}>
            <div className="modal" style={{ maxWidth: 920 }}>
              <div className="modal-head" style={{ alignItems: 'flex-start' }}>
                <div>
                  <div className="flex" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                    <h3 style={{ margin: 0 }}>Debit Details</h3>
                    {locked && (
                      <span className="pill amber" style={{ fontSize: 10.5 }}>
                        🔒 {totalPaid > 0 ? 'Read-only · Payment recorded' : 'Read-only'}
                      </span>
                    )}
                  </div>
                  <div className="muted mono" style={{ fontSize: 11.5, marginTop: 2 }}>
                    RA-{bill.ra_no} · {bill.tax_bill?.bill_number || bill.abstract_number}
                  </div>
                </div>
                <button className="x" onClick={() => setShowDebit(false)}>✕</button>
              </div>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14, padding: '14px 18px' }}>
                {/* Live summary KPI strip */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: 8 }}>
                  <div className="card" style={{ padding: '9px 12px', background: 'var(--surface-subtle)' }}>
                    <div className="muted" style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Gross Amount</div>
                    <div className="strong" style={{ fontSize: 15, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{inr(bill.gross_amount)}</div>
                  </div>
                  <div className="card" style={{ padding: '9px 12px', borderColor: 'color-mix(in srgb, var(--red) 40%, var(--border))', background: 'color-mix(in srgb, var(--red) 8%, var(--surface-subtle))' }}>
                    <div className="muted" style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Debit Total</div>
                    <div className="strong" style={{ fontSize: 15, marginTop: 2, color: 'var(--red)', fontVariantNumeric: 'tabular-nums' }}>−{inr(debitTotal)}</div>
                  </div>
                  <div className="card" style={{ padding: '9px 12px', borderColor: 'color-mix(in srgb, var(--amber) 40%, var(--border))', background: 'color-mix(in srgb, var(--amber) 8%, var(--surface-subtle))' }}>
                    <div className="muted" style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Hold + Advance</div>
                    <div className="strong" style={{ fontSize: 15, marginTop: 2, color: 'var(--amber)', fontVariantNumeric: 'tabular-nums' }}>−{inr(num(debit.hold_bill_amount) + num(debit.advance_recovery))}</div>
                  </div>
                  <div className="card" style={{ padding: '9px 12px', borderColor: 'color-mix(in srgb, var(--green) 42%, var(--border))', background: 'color-mix(in srgb, var(--green) 10%, var(--surface-subtle))' }}>
                    <div className="muted" style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>Est. Net Payable</div>
                    <div className="strong" style={{ fontSize: 15, marginTop: 2, color: 'var(--green)', fontVariantNumeric: 'tabular-nums' }}>{inr(estNet)}</div>
                  </div>
                </div>

                {/* Hold & Advance Recovery */}
                <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px', background: 'var(--surface-subtle)' }}>
                  <div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
                    Hold &amp; Advance Recovery
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: 10 }}>
                    <div className="field" style={{ margin: 0 }}>
                      <label style={{ fontSize: 12 }}>Hold Bill Amount</label>
                      <MoneyInput readOnly={locked} value={debit.hold_bill_amount} onChange={(e) => setDebit({ ...debit, hold_bill_amount: e.target.value })} />
                    </div>
                    <div className="field" style={{ margin: 0 }}>
                      <label style={{ fontSize: 12 }}>Advance Recovery</label>
                      <MoneyInput readOnly={locked} value={debit.advance_recovery} onChange={(e) => setDebit({ ...debit, advance_recovery: e.target.value })} />
                    </div>
                  </div>
                </div>

                {/* Debit Heads */}
                <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px' }}>
                  <div className="flex-between" style={{ marginBottom: 8, gap: 8, flexWrap: 'wrap' }}>
                    <div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Debit Heads
                    </div>
                    <span className="muted" style={{ fontSize: 11 }}>Configured in Settings → Masters → Debit Details</span>
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(170px, 100%), 1fr))', gap: 10 }}>
                    {standardHeads.map(([key, label]) => (
                      <div className="field" key={key} style={{ margin: 0 }}>
                        <label style={{ fontSize: 12 }}>{label}</label>
                        <MoneyInput readOnly={locked} value={debit[key]} onChange={(e) => setDebit({ ...debit, [key]: e.target.value })} />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Extra debit heads configured in Settings → Masters → Debit Details */}
                {(customHeads.length > 0 || debit.lines.length > 0) && (
                  <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '12px 14px' }}>
                    <div className="flex-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                      <div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Additional Debit Lines
                      </div>
                      {!locked && (
                        <button type="button" className="btn xs primary" onClick={() => setDebit({ ...debit, lines: [...debit.lines, { head: customHeads[0]?.label || '', amount: '' }] })}>
                          <IcPlus /> Add line
                        </button>
                      )}
                    </div>
                    <div className="table-wrap mt8">
                      <table className="tbl">
                        <thead><tr><th>Debit head</th><th style={{ width: 160 }}>Amount (₹)</th>{!locked && <th style={{ width: 44 }}></th>}</tr></thead>
                        <tbody>
                          {(debit.lines || []).map((l, i) => (
                            <tr key={i}>
                              <td>
                                <SearchableSelect disabled={locked} className="input sm" value={l.head} onChange={(e) => setDebit({ ...debit, lines: debit.lines.map((x, ix) => ix === i ? { ...x, head: e.target.value } : x) })}>
                                  <option value="">— Select head —</option>
                                  {[...new Set([...customHeads.map((o) => o.label), l.head].filter(Boolean))].map((h) => <option key={h} value={h}>{h}</option>)}
                                </SearchableSelect>
                              </td>
                              <td><input readOnly={locked} disabled={locked} className="input sm" type="number" min="0" step="0.01" placeholder="0.00" value={l.amount} onChange={(e) => setDebit({ ...debit, lines: debit.lines.map((x, ix) => ix === i ? { ...x, amount: e.target.value } : x) })} /></td>
                              {!locked && <td><button type="button" className="btn xs danger icon-action" aria-label="Remove debit line" title="Remove debit line" onClick={() => setDebit({ ...debit, lines: debit.lines.filter((_, ix) => ix !== i) })}><IcTrash /></button></td>}
                            </tr>
                          ))}
                          {debit.lines.length === 0 && <tr><td colSpan={locked ? 2 : 3} className="muted" style={{ fontSize: 12.5 }}>{locked ? 'No extra debit lines.' : 'No extra debit lines — click “Add line” to add one.'}</td></tr>}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {/* Descriptions side-by-side */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(260px, 100%), 1fr))', gap: 12 }}>
                  <div className="field" style={{ margin: 0 }}>
                    <label style={{ fontSize: 12 }}>Stage Description</label>
                    <LimitArea readOnly={locked} value={debit.stage_description} onChange={(v) => setDebit({ ...debit, stage_description: v })} placeholder={locked ? '—' : 'Stage of the work'} />
                  </div>
                  <div className="field" style={{ margin: 0 }}>
                    <label style={{ fontSize: 12 }}>Bill Description</label>
                    <LimitArea readOnly={locked} value={debit.bill_description} onChange={(v) => setDebit({ ...debit, bill_description: v })} placeholder={locked ? '—' : 'Short bill description'} />
                  </div>
                </div>

                {/* Release Hold Amount */}
                <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 14px', background: 'var(--surface-subtle)' }}>
                  <div className="flex-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                    <span className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      Release Hold Amount
                    </span>
                    {openHolds.length === 0 && <span className="muted" style={{ fontSize: 12 }}>No active holds on this bill</span>}
                  </div>
                  {openHolds.length > 0 && (
                    <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {openHolds.map((h) => (
                        <div key={h.id} className="flex-between" style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px', background: 'var(--card)' }}>
                          <span><b>{inr(h.amount)}</b> <span className="muted" style={{ fontSize: 12 }}>{h.reason || 'Hold'}</span></span>
                          {!locked && canReleaseHold && (
                            <button type="button" className="btn xs green icon-action" disabled={busy} aria-label="Release hold" title="Release hold" onClick={() => releaseHold(h)}><IcCheckCircle /></button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                  {(bill.holds || []).some((h) => h.released_at) && (
                    <div className="hint mt6" style={{ fontSize: 11.5 }}>
                      Released earlier: {(bill.holds || []).filter((h) => h.released_at).map((h) => `${inr(h.amount)} (${fmtDateTime(h.released_at)})`).join(', ')}
                    </div>
                  )}
                </div>
              </div>
              <div className="modal-foot" style={{ justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <div>
                  {!locked && can.debit_delete && bill.debit_note && (
                    <button type="button" className="btn danger-solid" disabled={busy} onClick={deleteDebit}>
                      <IcTrash /> Delete Debit
                    </button>
                  )}
                </div>
                <div className="flex" style={{ gap: 8 }}>
                  <button className="btn" onClick={() => setShowDebit(false)}>Close</button>
                  {!locked && (
                    <button className="btn primary" disabled={busy} onClick={saveDebit}>{busy ? <span className="spinner" /> : 'Save Debit'}</button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Reject reason prompt — reason is mandatory (backend enforces it too) */}
      {showTaxReject && taxBill && (
        <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setShowTaxReject(false)}>
          <div className="modal" style={{ maxWidth: 460 }}>
            <div className="modal-head"><h3>Reject Bill — {taxBill.bill_number}</h3><button className="x" onClick={() => setShowTaxReject(false)}>✕</button></div>
            <div className="modal-body">
              <div className="field">
                <label>Reason for rejection *</label>
                <textarea className="input" rows={4} maxLength={500} placeholder="State clearly what must be corrected…" value={taxRejectReason} onChange={(e) => setTaxRejectReason(e.target.value)} />
              </div>
            </div>
            <div className="modal-foot">
              <button className="btn" disabled={busy} onClick={() => setShowTaxReject(false)}>Cancel</button>
              <button className="btn danger" disabled={busy || !taxRejectReason.trim()} onClick={() => actTaxBill('reject', taxRejectReason.trim())}>
                {busy ? <span className="spinner" /> : 'Reject Bill'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showReject && (
        <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setShowReject(false)}>
          <div className="modal" style={{ maxWidth: 520 }}>
            <div className="modal-head"><h3>Reject abstract — reason</h3><button className="x" onClick={() => setShowReject(false)}>✕</button></div>
            <div className="modal-body">
              <p className="hint" style={{ marginTop: 0 }}>The vendor is notified with this reason. An abstract cannot be rejected without a reason.</p>
              <textarea className="input" rows={4} placeholder="Why is this abstract rejected?" value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} />
            </div>
            <div className="modal-foot">
              <button className="btn danger" disabled={busy || !rejectReason.trim()} onClick={() => act('reject', rejectReason.trim())}>{busy ? <span className="spinner" /> : 'Reject Abstract'}</button>
              <button className="btn" onClick={() => setShowReject(false)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* Invoice modal */}
      {showInv && (
        <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setShowInv(false)}>
          <div className="modal">
            <div className="modal-head"><h3>Submit Tax Invoice</h3><button className="x" onClick={() => { setShowInv(false); setInvoiceDocuments([]); }}>✕</button></div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field"><label>Invoice number *</label><input className="input" value={inv.invoice_number} onChange={(e) => setInv({ ...inv, invoice_number: e.target.value })} placeholder="INV/26-27/081" /></div>
                <div className="field"><label>Invoice date</label><input className="input" type="date" value={inv.invoice_date} onChange={(e) => setInv({ ...inv, invoice_date: e.target.value })} /></div>
              </div>
              <p className="hint mt8">Taxable {inr(bill.total_amount)} + GST {inr(bill.gst_amount)} = <b>{inr(bill.total_amount + bill.gst_amount)}</b> from the abstract.</p>
              <div className="mt14">
                <DocumentUploadField documents={invoiceDocuments} onChange={setInvoiceDocuments} disabled={busy} label="Tax invoice documents" />
              </div>
            </div>
            <div className="modal-foot">
              <button className="btn" onClick={() => { setShowInv(false); setInvoiceDocuments([]); }}>Cancel</button>
              <button className="btn primary" disabled={busy || !inv.invoice_number} onClick={submitInvoice}>Submit Invoice</button>
            </div>
          </div>
        </div>
      )}

      {/* Payment modal — Full Payment vs Partly Payment */}
      {showPay && (() => {
        const payAmount = payType === 'full' ? balanceDue : num(pay.amount);
        const remainingAfter = Math.max(0, balanceDue - payAmount);
        const overLimit = payType === 'partial' && payAmount > balanceDue + 0.01;
        const invalidAmt = payAmount <= 0 || overLimit;
        return (
          <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setShowPay(false)}>
            <div className="modal" style={{ maxWidth: 560 }}>
              <div className="modal-head" style={{ alignItems: 'flex-start' }}>
                <div>
                  <h3 style={{ margin: 0 }}>Record Payment</h3>
                  <div className="muted mono" style={{ fontSize: 11.5, marginTop: 2 }}>
                    {bill.tax_bill?.bill_number || bill.abstract_number}
                  </div>
                </div>
                <button className="x" onClick={() => setShowPay(false)}>✕</button>
              </div>
              <div className="modal-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                {/* Compact balance strip */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8 }}>
                  <div className="card" style={{ padding: '8px 10px', background: 'var(--surface-subtle)' }}>
                    <div className="muted" style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' }}>Net Payable</div>
                    <div className="strong" style={{ fontSize: 14, marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{inr(bill.net_payable)}</div>
                  </div>
                  <div className="card" style={{ padding: '8px 10px', background: 'var(--surface-subtle)' }}>
                    <div className="muted" style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' }}>Paid So Far</div>
                    <div className="strong" style={{ fontSize: 14, marginTop: 2, color: 'var(--green)', fontVariantNumeric: 'tabular-nums' }}>{inr(totalPaid)}</div>
                  </div>
                  <div className="card" style={{ padding: '8px 10px', borderColor: 'color-mix(in srgb, var(--amber) 42%, var(--border))', background: 'color-mix(in srgb, var(--amber) 9%, var(--surface-subtle))' }}>
                    <div className="muted" style={{ fontSize: 10, fontWeight: 700, textTransform: 'uppercase' }}>Balance Due</div>
                    <div className="strong" style={{ fontSize: 14, marginTop: 2, color: 'var(--amber)', fontVariantNumeric: 'tabular-nums' }}>{inr(balanceDue)}</div>
                  </div>
                </div>

                {/* Full vs Partly Payment toggle */}
                <div>
                  <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 6 }}>Payment Type</label>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                    <button
                      type="button"
                      className={`btn ${payType === 'full' ? 'green' : ''}`}
                      onClick={() => {
                        setPayType('full');
                        setPay((prev) => ({ ...prev, amount: balanceDue.toFixed(2) }));
                      }}
                    >
                      {payType === 'full' ? '✓ ' : ''}Full Payment
                    </button>
                    <button
                      type="button"
                      className={`btn ${payType === 'partial' ? 'primary' : ''}`}
                      onClick={() => {
                        setPayType('partial');
                        setPay((prev) => ({ ...prev, amount: '' }));
                      }}
                    >
                      {payType === 'partial' ? '✓ ' : ''}Partly Payment
                    </button>
                  </div>
                </div>

                {/* Amount display / input */}
                {payType === 'full' ? (
                  <div style={{ border: '1px solid color-mix(in srgb, var(--green) 42%, var(--border))', background: 'color-mix(in srgb, var(--green) 9%, var(--surface-subtle))', borderRadius: 10, padding: '12px 14px' }}>
                    <div className="flex-between" style={{ gap: 8 }}>
                      <div>
                        <div className="muted" style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase' }}>Full Payment Amount</div>
                        <div className="strong" style={{ fontSize: 20, color: 'var(--green)', marginTop: 2, fontVariantNumeric: 'tabular-nums' }}>{inr(balanceDue)}</div>
                      </div>
                      <span className="pill green" style={{ fontSize: 11 }}>Remaining: ₹ 0.00</span>
                    </div>
                  </div>
                ) : (
                  <div className="field" style={{ margin: 0 }}>
                    <label style={{ fontSize: 12 }}>Part Payment Amount (₹) *</label>
                    <MoneyInput
                      value={pay.amount}
                      onChange={(e) => setPay({ ...pay, amount: e.target.value })}
                      placeholder={`Enter up to ${balanceDue.toFixed(2)}`}
                    />
                    <div className="flex-between mt4" style={{ fontSize: 11.5 }}>
                      <span style={{ color: overLimit ? 'var(--red)' : 'var(--muted)' }}>
                        {overLimit ? `Cannot exceed ${inr(balanceDue)}` : `Remaining after payment: ${inr(remainingAfter)}`}
                      </span>
                      <button
                        type="button"
                        className="hl-link"
                        style={{ background: 'none', border: 'none', padding: 0, cursor: 'pointer', fontSize: 11.5 }}
                        onClick={() => setPay((prev) => ({ ...prev, amount: balanceDue.toFixed(2) }))}
                      >
                        Fill full balance
                      </button>
                    </div>
                  </div>
                )}

                <div className="form-grid">
                  <div className="field" style={{ margin: 0 }}>
                    <label style={{ fontSize: 12 }}>Payment Date *</label>
                    <input className="input" type="date" value={pay.payment_date} onChange={(e) => setPay({ ...pay, payment_date: e.target.value })} />
                  </div>
                  <div className="field" style={{ margin: 0 }}>
                    <label style={{ fontSize: 12 }}>Payment Mode</label>
                    <SearchableSelect className="input" value={pay.mode} onChange={(e) => setPay({ ...pay, mode: e.target.value })}>
                      <option value="bank">Bank transfer</option>
                      <option value="cheque">Cheque</option>
                      <option value="upi">UPI</option>
                    </SearchableSelect>
                  </div>
                  <div className="field span-2" style={{ margin: 0 }}>
                    <label style={{ fontSize: 12 }}>UTR / Reference No.</label>
                    <input className="input" placeholder="Optional transaction reference" value={pay.utr} onChange={(e) => setPay({ ...pay, utr: e.target.value })} />
                  </div>
                </div>
              </div>
              <div className="modal-foot">
                <button className="btn" onClick={() => setShowPay(false)}>Cancel</button>
                <button className="btn green" disabled={busy || invalidAmt} onClick={recordPayment}>
                  {busy ? <span className="spinner" /> : payType === 'full' ? `Pay Full ${inr(balanceDue)}` : `Record ${inr(payAmount)}`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </AppShell>
  );
}
