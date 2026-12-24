'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import Topsheet from '@/components/Topsheet';
import { apiDownload, apiGet, apiPost, apiPostForm } from '@/lib/api';
import { useAuth } from '@/lib/auth';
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

function LimitArea({ value, onChange, placeholder }) {
  const wc = wordCount(value);
  return (
    <>
      <textarea className="input" rows={2} placeholder={placeholder} value={value}
        onChange={(e) => onChange(clampWords(e.target.value))} />
      <div className={`word-limit mt4 ${wc > 14 ? 'over' : ''}`}>Maximum 14 words — {wc}/14</div>
    </>
  );
}

function BillItemsTable({ bill }) {
  if (!bill.items?.length) return <div className="empty">No abstract items have been added to this Bill.</div>;

  return (
    <div className="table-wrap">
      <table className="tbl">
        <thead><tr><th>Sr</th><th>WBS</th><th>Description</th><th>Unit</th><th className="num">BOQ Qty</th><th className="num">Prev Qty</th><th className="num">This Bill Qty</th><th className="num">Rate</th><th className="num">Amount</th><th className="num">GST</th><th className="num">Retention</th><th className="num">Total</th></tr></thead>
        <tbody>
          {bill.items.map((item) => (
            <tr key={item.id}>
              <td className="muted">{item.sr_no}</td>
              <td className="mono" style={{ fontSize: 12 }}>{item.wbs_code || '—'}</td>
              <td style={{ maxWidth: 320 }}>{item.description}</td>
              <td>{item.unit || '—'}</td>
              <td className="num">{Number(item.boq_qty).toLocaleString()}</td>
              <td className="num muted">{item.prev_qty}</td>
              <td className="num strong" style={{ color: 'var(--primary)' }}>{item.qty}</td>
              <td className="num">{inr(item.rate, false)}</td>
              <td className="num">{inr(item.amount, false)}</td>
              <td className="num">{inr(item.gst_amount, false)} <span className="muted">({item.gst_percent}%)</span></td>
              <td className="num">−{inr(item.retention_amount, false)} <span className="muted">({item.retention_percent}%)</span></td>
              <td className="num strong">{inr(item.total, false)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr style={{ background: '#fbfcfe' }}>
            <td colSpan={8} className="num strong">Totals</td>
            <td className="num strong">{inr(bill.total_amount, false)}</td>
            <td className="num strong">{inr(bill.gst_amount, false)}</td>
            <td className="num strong">−{inr(bill.retention_amount, false)}</td>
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
  const [tab, setTab] = useState(search?.get('tab') === 'chat' ? 'thread' : search?.get('tab') === 'approvals' ? 'abstract' : 'abstract');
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
  const [pay, setPay] = useState({ payment_date: new Date().toISOString().slice(0, 10), amount: '', mode: 'bank', utr: '', remarks: '' });
  const [showReject, setShowReject] = useState(false);
  const [rejectReason, setRejectReason] = useState('');
  const [showAllMessages, setShowAllMessages] = useState(false);
  const printMode = search?.get('print') === '1';
  const debitParam = search?.get('debit') === '1';

  const load = useCallback(async () => {
    try { setBill(await apiGet(`/bills/${id}`)); } catch (e) { toast(errMsg(e), 'err'); }
  }, [id, toast]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (bill && tab === 'thread' && !bill.can?.observe) setTab('abstract');
  }, [bill, tab]);

  const loadTs = useCallback(async (quiet = false) => {
    if (!quiet) setTsLoading(true);
    try { setTs(await apiGet(`/bills/${id}/topsheet`)); } catch (e) { toast(errMsg(e), 'err'); } finally { setTsLoading(false); }
  }, [id, toast]);

  useEffect(() => {
    if ((tab === 'topsheet' || printMode) && !ts) loadTs();
  }, [tab, ts, loadTs, printMode]);

  // Deep links from the bills list: ?debit=1 opens the debit popup, ?print=1 prints the top sheet.
  useEffect(() => {
    if (!bill) return;
    if (debitParam && !showDebit) { openDebit(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bill, debitParam]);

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
    setBusy(true);
    try { await apiPost(`/bills/${id}/payments`, pay); setShowPay(false); toast('Payment recorded'); await load(); }
    catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const sendMsg = async () => {
    if (!msg.trim()) return;
    try {
      await apiPost(`/bills/${id}/messages`, { body: msg, kind: msgKind });
      setMsg(''); await load();
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const can = bill.can || {};
  const canApprove = bill.status === 'in_approval' && can.approve;
  const canReject = bill.status === 'in_approval' && can.reject;
  const canObserve = can.observe;
  const abstractApproved = ['abstract_approved', 'bill_in_approval', 'approved'].includes(bill.status);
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
        <div>
          <h1 style={{ fontSize: 18 }}>RA Bill {bill.ra_no} <span className="pill gray mono" style={{ fontSize: 12, marginLeft: 6 }}>{bill.abstract_number}</span></h1>
          <span className="sub">
            <Link className="hl-link" href={`/work-orders/${bill.work_order?.id || bill.work_order_id}`}>{bill.work_order?.order_number}</Link> • {bill.work_order?.vendor} • {fmtDate(bill.bill_date)}
          </span>
        </div>
        <div className="actions">
          <span className={`pill ${STATUS_PILL[bill.status]}`} style={{ fontSize: 13 }}>{statusLabel[bill.status]}</span>
          {canApprove && <button type="button" className="btn green" disabled={busy}
            onClick={() => act('approve')}>✓ Approve Abstract</button>}
          {canObserve && <button type="button" className="btn warning" onClick={() => setTab('thread')}><IcChat /> Observation</button>}
          {canReject && <button type="button" className="btn danger-solid" disabled={busy}
            onClick={() => { setRejectReason(''); setShowReject(true); }}>✕ Reject Abstract</button>}
          {canApprove && <input className="input" style={{ width: 180 }} placeholder="Remarks (optional)" value={remarks} onChange={(e) => setRemarks(e.target.value)} />}
          {can.debit && <button className="btn" onClick={openDebit}><IcAlert /> Debit Details</button>}
          <button className="btn" onClick={() => { window.open(`/bills/${id}?print=1`, '_blank'); }}><IcDownload /> Top Sheet PDF</button>
          {can.edit && <button className="btn" onClick={() => window.location.assign(`/work-orders/${bill.work_order?.id || bill.work_order_id}`)}>Edit quantities</button>}
          {can.submit && <button className="btn primary" disabled={busy} onClick={submit}>{busy ? <span className="spinner" /> : 'Submit for Approval'}</button>}
        </div>
      </div>

      {/* Work status strip — same iconography as the bills list (image-10) */}
      {chain.length > 0 && (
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
        <div className="card card-pad mb14" style={{ borderLeft: '4px solid var(--red)', background: '#fff8f8' }}>
          <b>This bill was rejected.</b>{' '}
          <span className="muted">Reason: {(chain.find((a) => a.status === 'rejected')?.remarks) || '—'}. Vendor may raise a fresh abstract.</span>
        </div>
      )}
      {bill.status === 'abstract_approved' && (
        <div className="card card-pad mb14 abstract-approved-notice">
          <div className="flex-between" style={{ flexWrap: 'wrap', gap: 8 }}>
            <div><b>Abstract approved ✓</b> <span className="muted">The vendor can now submit the tax invoice to create a separate Bill for its approval sequence.</span></div>
            <div className="flex">
              {can.invoice && <button type="button" className="btn sm primary" aria-label="Submit tax invoice" title="Submit tax invoice" onClick={() => { setInvoiceDocuments([]); setShowInv(true); }}><IcSend /> Submit Tax Invoice</button>}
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
        {abstractApproved && <button className={tab === 'bill' ? 'on' : ''} onClick={() => setTab('bill')}>Bill (RA quantities)</button>}
        <button className={tab === 'topsheet' ? 'on' : ''} onClick={() => setTab('topsheet')}>Top Sheet</button>
        {canObserve && (
          <button className={tab === 'thread' ? 'on' : ''} onClick={() => setTab('thread')}>
            Observations &amp; Chat {msgCount > 0 && <span className="pill blue" style={{ marginLeft: 6, fontSize: 10 }}>{msgCount}</span>}
            {obsCount > 0 && <span className="pill red" style={{ marginLeft: 4, fontSize: 10 }}>{obsCount}</span>}
          </button>
        )}
        <button className={tab === 'timeline' ? 'on' : ''} onClick={() => setTab('timeline')}>Timeline</button>
      </div>

      {tab === 'abstract' && (
        <div className="card card-pad">
          <h3 className="card-title">Abstract — approval document</h3>
          <div className="card-sub">The abstract carries the certification, approval, and complete item quantities for this RA bill.</div>
          <div className="form-grid" style={{ marginTop: 8 }}>
            <div><div className="hint">Abstract Number</div><b className="mono" style={{ fontSize: 12.5 }}>{bill.abstract_number}</b></div>
            <div><div className="hint">Work Order</div><b><Link className="hl-link" href={`/work-orders/${bill.work_order?.id || bill.work_order_id}`}>{bill.work_order?.order_number}</Link></b></div>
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
              <div key={a.id} className="card card-pad" style={{ boxShadow: 'none', display: 'flex', alignItems: 'center', gap: 14, borderLeft: `4px solid ${a.status === 'approved' ? 'var(--green)' : a.status === 'rejected' ? 'var(--red)' : a.status === 'skipped' ? 'var(--text-3)' : 'var(--amber)'}` }}>
                <div style={{ width: 60 }}><div className="hint">Level</div><b style={{ fontSize: 17 }}>{a.level}</b></div>
                <div style={{ flex: 1 }}>
                  <b>{a.approver?.name}</b>
                  <div className="muted" style={{ fontSize: 12 }}>{a.approver?.email}</div>
                  {a.remarks && <div style={{ fontSize: 12.5, marginTop: 4, fontStyle: 'italic' }}>“{a.remarks}”</div>}
                </div>
                <div style={{ textAlign: 'right', fontSize: 12 }}>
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
        </div>
      )}

      {tab === 'bill' && (
        <div className="card">
          <div className="card-pad" style={{ paddingBottom: 8 }}>
            <h3 className="card-title">RA Bill — measurement &amp; quantities</h3>
            <div className="card-sub">The vendor bill as measured on site — BOQ quantity, previously billed quantity, quantity in this bill and amounts</div>
          </div>
          <BillItemsTable bill={bill} />
        </div>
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
        <div className="card card-pad">
          <h3 className="card-title"><IcChat /> Observations &amp; chat — one thread per bill</h3>
          <div className="card-sub">Approvers at every level and the vendor raise observations and chat here. Every entry notifies the other side.</div>
          <div className="flex" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            <div className="seg">
              <button type="button" className={msgKind === 'message' ? 'on' : ''} onClick={() => setMsgKind('message')}>Message</button>
              <button type="button" className={msgKind === 'observation' ? 'on' : ''} onClick={() => setMsgKind('observation')}>Observation</button>
            </div>
            <input className="input" style={{ flex: 1, minWidth: 220 }}
              placeholder={msgKind === 'observation' ? 'Write a new observation…' : 'Write a message…'}
              value={msg} onChange={(e) => setMsg(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && sendMsg()} />
            <button className={`btn ${msgKind === 'observation' ? 'warning' : 'primary'}`} disabled={!msg.trim()} onClick={sendMsg}>
              <IcSend /> {msgKind === 'observation' ? 'Add Observation' : 'Send'}
            </button>
          </div>
          <div style={{ maxHeight: 400, overflowY: 'auto', marginBottom: 12, paddingRight: 4, marginTop: 8 }}>
            {(showAllMessages ? bill.messages || [] : (bill.messages || []).slice(0, 5)).map((m) => (m.kind || 'message') === 'observation' ? (
              <div key={m.id} className="obs-card">
                <div className="meta">
                  <span className="pill amber" style={{ fontSize: 10 }}>OBSERVATION</span>
                  <b>{m.sender}</b>
                  <span className="pill gray" style={{ fontSize: 10, textTransform: 'capitalize' }}>{m.sender_type}</span>
                  <span style={{ marginLeft: 'auto' }}>{fmtDateTime(m.created_at)}</span>
                </div>
                <div style={{ fontSize: 13.5 }}>{m.body}</div>
              </div>
            ) : (
              <div key={m.id} className={`msg-bubble ${m.sender_id === user.id ? 'mine' : ''}`}>
                <span className="when">{fmtDateTime(m.created_at)}</span>
                <div className="who">{m.sender} <span className="pill gray" style={{ fontSize: 9.5, textTransform: 'capitalize' }}>{m.sender_type}</span></div>
                {m.body}
              </div>
            ))}
            {(!bill.messages || bill.messages.length === 0) && <div className="empty">No observations or messages yet</div>}
          </div>
          {bill.messages?.length > 5 && (
            <button className="btn sm" type="button" onClick={() => setShowAllMessages((show) => !show)}>
              {showAllMessages ? 'Show latest 5' : 'Details · Show all chat'}
            </button>
          )}
        </div>
      )}

      {tab === 'timeline' && (
        <div className="card card-pad">
          <h3 className="card-title">Activity timeline</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {bill.events?.map((e, i) => (
              <div key={e.id} style={{ display: 'flex', gap: 12, padding: '9px 0', borderBottom: i < bill.events.length - 1 ? '1px dashed var(--border)' : 'none' }}>
                <span className="pill blue" style={{ height: 'fit-content', textTransform: 'capitalize' }}>{e.action.replace(/_/g, ' ')}</span>
                <div style={{ flex: 1 }}>{e.description}</div>
                <div className="muted" style={{ fontSize: 12, whiteSpace: 'nowrap' }}>{fmtDateTime(e.created_at)}</div>
              </div>
            ))}
            {(!bill.events || bill.events.length === 0) && <div className="empty">No activity yet</div>}
          </div>
        </div>
      )}

      {/* ── Debit Details popup — image-11 ── */}
      {showDebit && (
        <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setShowDebit(false)}>
          <div className="modal" style={{ maxWidth: 980 }}>
            <div className="modal-head"><h3>Debit Details</h3><button className="x" onClick={() => setShowDebit(false)}>✕</button></div>
            <div className="modal-body">
              <div className="debit-grid">
                <div className="field"><label>Hold Bill Amount</label><input className="input" type="number" min="0" value={debit.hold_bill_amount} onChange={(e) => setDebit({ ...debit, hold_bill_amount: e.target.value })} /></div>
                <div className="field"><label>Advance Recovery</label><input className="input" type="number" min="0" value={debit.advance_recovery} onChange={(e) => setDebit({ ...debit, advance_recovery: e.target.value })} /></div>
                {standardHeads.map(([key, label]) => (
                  <div className="field" key={key}><label>{label}</label><input className="input" type="number" min="0" value={debit[key]} onChange={(e) => setDebit({ ...debit, [key]: e.target.value })} /></div>
                ))}
                <div className="field debit-span-2"><label>Stage Description</label>
                  <LimitArea value={debit.stage_description} onChange={(v) => setDebit({ ...debit, stage_description: v })} placeholder="Stage of the work (max 14 words)" />
                </div>
                <div className="field debit-span-2"><label>Bill Description</label>
                  <LimitArea value={debit.bill_description} onChange={(v) => setDebit({ ...debit, bill_description: v })} placeholder="Short bill description (max 14 words)" />
                </div>
              </div>

              {/* Extra debit heads configured in Settings → Masters → Debit Details */}
              {(customHeads.length > 0 || debit.lines.length > 0) && (
                <>
                  <div className="divider" />
                  <div className="flex-between">
                    <b>Other debit details <span className="muted" style={{ fontWeight: 400, fontSize: 12 }}>— configured under Settings → Masters → Debit Details</span></b>
                    <button type="button" className="btn xs icon-action" aria-label="Add debit line" title="Add debit line" onClick={() => setDebit({ ...debit, lines: [...debit.lines, { head: customHeads[0]?.label || '', amount: '' }] })}><IcPlus /></button>
                  </div>
                  <div className="table-wrap mt8">
                    <table className="tbl">
                      <thead><tr><th>Debit head</th><th style={{ width: 160 }}>Amount (₹)</th><th style={{ width: 44 }}></th></tr></thead>
                      <tbody>
                        {(debit.lines || []).map((l, i) => (
                          <tr key={i}>
                            <td>
                              <SearchableSelect className="input sm" value={l.head} onChange={(e) => setDebit({ ...debit, lines: debit.lines.map((x, ix) => ix === i ? { ...x, head: e.target.value } : x) })}>
                                <option value="">— Select head —</option>
                                {[...new Set([...customHeads.map((o) => o.label), l.head].filter(Boolean))].map((h) => <option key={h} value={h}>{h}</option>)}
                              </SearchableSelect>
                            </td>
                            <td><input className="input sm" type="number" min="0" value={l.amount} onChange={(e) => setDebit({ ...debit, lines: debit.lines.map((x, ix) => ix === i ? { ...x, amount: e.target.value } : x) })} /></td>
                            <td><button type="button" className="btn xs danger icon-action" aria-label="Remove debit line" title="Remove debit line" onClick={() => setDebit({ ...debit, lines: debit.lines.filter((_, ix) => ix !== i) })}><IcTrash /></button></td>
                          </tr>
                        ))}
                        {debit.lines.length === 0 && <tr><td colSpan={3} className="muted">No extra debit lines — add one with “+ Add line”.</td></tr>}
                      </tbody>
                    </table>
                  </div>
                </>
              )}

              <div className="flex-between mt14" style={{ alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
                <div style={{ flex: 1, minWidth: 280 }}>
                  <b style={{ fontSize: 15 }}>Release Hold Amount</b>
                  {openHolds.length === 0 ? (
                    <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>No hold items found.</div>
                  ) : (
                    <div style={{ marginTop: 6, display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {openHolds.map((h) => (
                        <div key={h.id} className="flex-between" style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px' }}>
                          <span><b>{inr(h.amount)}</b> <span className="muted" style={{ fontSize: 12 }}>{h.reason || 'Hold'}</span></span>
                          <button type="button" className="btn xs green icon-action" disabled={busy} aria-label="Release hold" title="Release hold" onClick={() => releaseHold(h)}><IcCheckCircle /></button>
                        </div>
                      ))}
                    </div>
                  )}
                  {(bill.holds || []).some((h) => h.released_at) && (
                    <div className="hint mt8">
                      Released earlier: {(bill.holds || []).filter((h) => h.released_at).map((h) => `${inr(h.amount)} (${fmtDateTime(h.released_at)})`).join(', ')}
                    </div>
                  )}
                </div>
                <div style={{ textAlign: 'right' }}>
                  <div className="hint">Debit total</div>
                  <div style={{ fontSize: 20, fontWeight: 800, color: 'var(--red)' }}>{inr(debitTotal)}</div>
                  <div className="hint">Hold on bill: {inr(num(debit.hold_bill_amount))} • Advance recovery: {inr(num(debit.advance_recovery))}</div>
                </div>
              </div>
            </div>
            <div className="modal-foot">
              <button className="btn primary" disabled={busy} onClick={saveDebit}>{busy ? <span className="spinner" /> : 'Submit'}</button>
              <button className="btn" onClick={() => setShowDebit(false)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Reject reason prompt — reason is mandatory (backend enforces it too) */}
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

      {/* Payment modal */}
      {showPay && (
        <div className="modal-overlay" onMouseDown={(e) => e.target === e.currentTarget && setShowPay(false)}>
          <div className="modal">
            <div className="modal-head"><h3>Record Payment</h3><button className="x" onClick={() => setShowPay(false)}>✕</button></div>
            <div className="modal-body">
              <div className="form-grid">
                <div className="field"><label>Payment date *</label><input className="input" type="date" value={pay.payment_date} onChange={(e) => setPay({ ...pay, payment_date: e.target.value })} /></div>
                <div className="field"><label>Amount (₹) *</label><input className="input" type="number" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: e.target.value })} /></div>
                <div className="field"><label>Mode</label>
                  <SearchableSelect className="input" value={pay.mode} onChange={(e) => setPay({ ...pay, mode: e.target.value })}>
                    <option value="bank">Bank transfer</option><option value="cheque">Cheque</option><option value="upi">UPI</option>
                  </SearchableSelect>
                </div>
                <div className="field"><label>UTR / Ref</label><input className="input" value={pay.utr} onChange={(e) => setPay({ ...pay, utr: e.target.value })} /></div>
              </div>
            </div>
            <div className="modal-foot">
              <button className="btn" onClick={() => setShowPay(false)}>Cancel</button>
              <button className="btn green" disabled={busy || !pay.amount} onClick={recordPayment}>Record Payment</button>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
