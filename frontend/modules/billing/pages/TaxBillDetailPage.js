'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { apiDownload, apiGet, apiPost } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { IcCheckCircle, IcChat, IcDownload, IcHourglass, IcSend, IcXCircle } from '@/components/Icons';
import { inr, fmtDate, fmtDateTime } from '@/lib/format';
import { confirmAction } from '@/lib/sweet-alert';

export default function TaxBillDetailPage() {
  const { id } = useParams();
  const search = useSearchParams();
  const toast = useToast();
  const [bill, setBill] = useState(null);
  const [messages, setMessages] = useState([]);
  const [events, setEvents] = useState([]);
  const [message, setMessage] = useState('');
  const [messageKind, setMessageKind] = useState('observation');
  const [sendingMessage, setSendingMessage] = useState(false);
  const [showAllMessages, setShowAllMessages] = useState(false);
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [downloadingDocumentId, setDownloadingDocumentId] = useState(null);
  const chatRef = useRef(null);

  const load = useCallback(async () => {
    try { setBill(await apiGet(`/tax-bills/${id}`)); }
    catch (e) { toast(errMsg(e), 'err'); }
  }, [id, toast]);

  useEffect(() => { load(); }, [load]);

  const loadMessages = useCallback(async (silent = false) => {
    if (!bill?.abstract_bill_id || !bill.can_observe) return;
    try {
      const abstract = await apiGet(`/bills/${bill.abstract_bill_id}?scope=bill`, silent ? { silent: true } : undefined);
      setMessages(abstract.messages || []);
      setEvents(abstract.events || []);
    } catch (e) {
      if (!silent) toast(errMsg(e), 'err');
    }
  }, [bill?.abstract_bill_id, bill?.can_observe, toast]);

  useEffect(() => { loadMessages(); }, [loadMessages]);

  // Silent background polling for real-time Tax Bill chat & observations.
  useEffect(() => {
    if (!bill?.abstract_bill_id || !bill.can_observe) return undefined;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      loadMessages(true);
    }, 4000);
    return () => clearInterval(interval);
  }, [bill?.abstract_bill_id, bill?.can_observe, loadMessages]);

  useEffect(() => {
    if (search?.get('tab') === 'chat' && bill?.can_observe) {
      setTimeout(() => chatRef.current?.scrollIntoView({ behavior: 'smooth' }), 100);
    }
  }, [bill, search]);

  const act = async (decision) => {
    const level = bill.action_level || bill.current_level;
    if (decision === 'approve' && !(await confirmAction(`Approve Bill ${bill.bill_number} at Level ${level}?`, { confirmText: 'Approve Bill' }))) return;
    if (decision === 'reject' && !(await confirmAction(`Reject Bill ${bill.bill_number} at Level ${level}? It will be returned for the appropriate correction or review.`, { confirmText: 'Reject Bill', danger: true }))) return;
    setBusy(true);
    try {
      const updated = await apiPost(`/tax-bills/${id}/act`, { decision, remarks });
      setBill(updated);
      toast(decision === 'approve'
        ? updated.status === 'approved' ? 'Bill approved — sent to Accounts for payment' : 'Bill approved at this level'
        : updated.status === 'returned_to_vendor' ? 'Bill returned to the vendor for correction' : 'Bill returned to Level 1');
      setRemarks('');
      await load();
    } catch (e) { toast(errMsg(e), 'err'); }
    finally { setBusy(false); }
  };

  const sendMessage = async () => {
    if (!message.trim() || sendingMessage) return;
    setSendingMessage(true);
    try {
      await apiPost(`/bills/${bill.abstract_bill_id}/messages`, { body: message.trim(), kind: messageKind, scope: 'bill' });
      const abstract = await apiGet(`/bills/${bill.abstract_bill_id}?scope=bill`);
      setMessages(abstract.messages || []);
      setEvents(abstract.events || []);
      setMessage('');
    } catch (e) { toast(errMsg(e), 'err'); }
    finally { setSendingMessage(false); }
  };

  const openChat = () => chatRef.current?.scrollIntoView({ behavior: 'smooth' });

  const downloadDocument = async (document) => {
    setDownloadingDocumentId(document.id);
    try { await apiDownload(`/bills/${bill.abstract_bill_id}/documents/${document.id}`, document.original_name); }
    catch (e) { toast(errMsg(e), 'err'); }
    finally { setDownloadingDocumentId(null); }
  };

  if (!bill) return <AppShell title="Bill"><div className="card card-pad"><span className="spinner" /> Loading Bill…</div></AppShell>;
  const approvals = bill.approvals || [];
  const currentApproval = bill.status === 'in_approval'
    ? approvals.find((approval) => approval.status === 'pending' && Number(approval.level) === Number(bill.current_level))
      || approvals.find((approval) => approval.status === 'pending')
    : null;
  const actionApproval = approvals.find((approval) => Number(approval.level) === Number(bill.action_level));
  const canApprove = bill.can_approve && bill.status === 'in_approval';
  const canReject = bill.can_reject && bill.status === 'in_approval';
  const canObserve = bill.can_observe;
  const canAct = canApprove || canReject;
  const itemTotals = (bill.items || []).reduce((totals, item) => ({
    amount: totals.amount + Number(item.amount || 0),
    gst: totals.gst + Number(item.gst_amount || 0),
    retention: totals.retention + Number(item.retention_amount || 0),
    total: totals.total + Number(item.total || 0),
  }), { amount: 0, gst: 0, retention: 0, total: 0 });

  return (
    <AppShell title="Tax Bill">
      <div className="page-head">
        <div>
          <h1>Bill {bill.bill_number}</h1>
          <span className="sub">Tax invoice {bill.invoice_number} · <span className={`pill ${bill.status === 'approved' ? 'green' : bill.status === 'rejected' ? 'red' : 'amber'}`}>{bill.status === 'returned_to_vendor' ? 'Returned to vendor' : bill.status.replaceAll('_', ' ')}</span></span>
        </div>
        <div className="actions">
          {canApprove && <button type="button" className="btn green" disabled={busy}
            onClick={() => act('approve')}>✓ Approve Bill</button>}
          {canObserve && <button type="button" className="btn warning" onClick={openChat}><IcChat /> Observation</button>}
          {canReject && <button type="button" className="btn danger-solid" disabled={busy || !remarks.trim()}
            onClick={() => act('reject')}>✕ Reject Bill</button>}
          {canAct && <input className="input" style={{ width: 220 }} maxLength={500} placeholder="Remarks / rejection reason" value={remarks} onChange={(e) => setRemarks(e.target.value)} />}
          <Link className="btn" href={`/bills/${bill.abstract_bill_id}`}>Open Abstract</Link>
        </div>
      </div>

      {bill.status === 'returned_to_vendor' && (
        <div className="card card-pad mb14" style={{ borderLeft: '4px solid var(--amber)', background: 'var(--amber-soft)', color: 'var(--text)' }}>
          <b>Returned to vendor for correction.</b>{' '}
          <span className="muted">Update the tax invoice from the abstract page and resubmit it to restart approvals from Level 1.</span>
        </div>
      )}

      <div className="stat-grid">
        <div className="stat"><div className="lbl">Project / Subproject</div><div className="val" style={{ fontSize: 16 }}>{bill.project} / {bill.subproject}</div></div>
        <div className="stat"><div className="lbl">Vendor</div><div className="val" style={{ fontSize: 16 }}>{bill.vendor}</div></div>
        <div className="stat"><div className="lbl">Tax Invoice Date</div><div className="val" style={{ fontSize: 16 }}>{fmtDate(bill.invoice_date)}</div></div>
        <div className="stat green"><div className="lbl">Invoice Total</div><div className="val" style={{ fontSize: 16 }}>{inr(bill.total_amount)}</div></div>
      </div>

      <div className="card card-pad mb14">
        <h3 className="card-title">Abstract Items · Bill quantities</h3>
        <div className="card-sub">All work items included in this Bill and their submitted quantities.</div>
        {bill.items?.length ? (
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
                  <td className="num strong">{inr(itemTotals.amount, false)}</td>
                  <td className="num strong">{inr(itemTotals.gst, false)}</td>
                  <td className="num strong">−{inr(itemTotals.retention, false)}</td>
                  <td className="num strong">{inr(itemTotals.total, false)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        ) : <div className="empty">No abstract items are available for this Bill.</div>}
      </div>

      {bill.documents?.length > 0 && (
        <div className="card card-pad mb14">
          <h3 className="card-title">Tax invoice documents</h3>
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

      <div className="card card-pad mb14">
        <h3 className="card-title">Bill approval levels</h3>
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Level</th><th>Approver</th><th>Status</th><th>Remarks</th><th>Acted at</th></tr></thead>
            <tbody>
              {approvals.map((approval) => {
                const isCurrent = currentApproval?.level === approval.level;
                const isEmergencyAction = bill.can_act && actionApproval?.level === approval.level && !isCurrent;
                const isWaiting = approval.status === 'pending' && !isCurrent && !isEmergencyAction;
                const displayStatus = isWaiting ? 'waiting' : approval.status;
                return (
                <tr key={approval.level} style={isCurrent || isEmergencyAction ? { background: 'var(--primary-soft)', fontWeight: 700 } : undefined}>
                  <td>Level {approval.level}</td><td>{approval.approver}</td>
                  <td>
                    <span className="ws-line">
                      {approval.status === 'approved' ? <IcCheckCircle size={15} style={{ color: 'var(--green)' }} />
                        : approval.status === 'rejected' ? <IcXCircle size={15} style={{ color: 'var(--red)' }} />
                          : <IcHourglass size={15} style={{ color: isCurrent ? 'var(--amber)' : 'var(--text-3)' }} />}
                      <span className={`pill ${approval.status === 'approved' ? 'green' : approval.status === 'skipped' ? 'gray' : approval.status === 'rejected' ? 'red' : isCurrent ? 'amber' : 'gray'}`}>
                        {isCurrent ? 'Pending now' : isEmergencyAction ? 'Emergency approval available' : displayStatus}
                      </span>
                    </span>
                  </td>
                  <td>{approval.remarks || '—'}</td><td>{fmtDate(approval.acted_at)}</td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {canAct && (
        <div className="card card-pad">
          <div className="hint mt8">
            {actionApproval && currentApproval && Number(actionApproval.level) > Number(currentApproval.level)
              ? `You are assigned Level ${actionApproval.level}. Approving now will mark pending lower levels as skipped; rejecting returns the Bill to Level 1.`
              : 'Approval proceeds one level at a time. The next level becomes active after this approval.'}
          </div>
        </div>
      )}

      {canObserve && (
        <div className="card chat-card mb14" id="bill-chat" ref={chatRef}>
          <div className="chat-card-head">
            <div>
              <h3 className="card-title flex" style={{ gap: 8, alignItems: 'center' }}>
                <IcChat />
                <span>Bill Observations &amp; Chat</span>
                <span className="chat-live-badge" title="Auto-updates every 4 seconds without refresh">
                  <i className="chat-live-dot" /> Live
                </span>
              </h3>
              <div className="card-sub" style={{ marginBottom: 0 }}>
                Separate from Abstract chat. Only observations and messages for this Tax Bill appear here.
              </div>
            </div>
            {messages.length > 5 && (
              <button className="btn xs" type="button" onClick={() => setShowAllMessages((show) => !show)}>
                {showAllMessages ? 'Show latest 5' : `Details · Show all (${messages.length})`}
              </button>
            )}
          </div>

          <div className="chat-composer">
            <div className="seg chat-mode-seg">
              <button type="button" className={messageKind === 'message' ? 'on' : ''} onClick={() => setMessageKind('message')}>Message</button>
              <button type="button" className={messageKind === 'observation' ? 'on' : ''} onClick={() => setMessageKind('observation')}>Observation</button>
            </div>
            <div className="chat-composer-input-row">
              <input
                className="input"
                maxLength={2000}
                placeholder={messageKind === 'observation' ? 'Write a new Bill observation…' : 'Write a Bill message…'}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && message.trim() && sendMessage()}
              />
              <button
                type="button"
                className={`btn ${messageKind === 'observation' ? 'warning' : 'primary'}`}
                disabled={sendingMessage || !message.trim()}
                onClick={sendMessage}
              >
                {sendingMessage ? <span className="spinner" /> : <><IcSend /> {messageKind === 'observation' ? 'Add' : 'Send'}</>}
              </button>
            </div>
          </div>

          <div className="chat-thread" style={{ maxHeight: 420, overflowY: 'auto', padding: '14px 16px', gap: 10 }}>
            {messages.length
              ? (showAllMessages ? messages : messages.slice(0, 5)).map((item) => {
                const mine = Number(item.sender_id) === Number(user?.id);
                const isObs = (item.kind || 'message') === 'observation';
                const initials = String(item.sender || '?').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
                const youInitials = String(user?.name || 'Y').split(/\s+/).map((w) => w[0]).slice(0, 2).join('').toUpperCase();
                if (isObs) {
                  return (
                    <div key={item.id} className={`chat-row${mine ? ' mine' : ''}`} style={{ alignItems: 'flex-end', gap: 8 }}>
                      {!mine && <span className="chat-avatar" style={{ background: 'color-mix(in srgb, var(--red) 18%, var(--card))', color: 'var(--red)' }}>{initials}</span>}
                      <div className="chat-obs" style={{ width: '50%', minWidth: 260, maxWidth: '100%', margin: 0, padding: '10px 14px', borderLeft: '3px solid var(--red)', boxSizing: 'border-box' }}>
                        <div className="chat-obs-head">
                          <span className="pill red" style={{ fontSize: 10 }}>OBSERVATION</span>
                          <b>{mine ? 'You' : (item.sender || 'Member')}</b>
                          {!mine && <span className="pill gray" style={{ fontSize: 9.5, textTransform: 'capitalize' }}>{item.sender_type}</span>}
                          <span className="chat-time">{fmtDateTime(item.created_at)}</span>
                        </div>
                        <div className="chat-obs-body" style={{ marginTop: 4 }}>{item.body}</div>
                      </div>
                      {mine && <span className="chat-avatar" style={{ background: 'color-mix(in srgb, var(--red) 18%, var(--card))', color: 'var(--red)' }}>{youInitials}</span>}
                    </div>
                  );
                }
                return (
                  <div key={item.id} className={`chat-row${mine ? ' mine' : ''}`} style={{ alignItems: 'flex-end', gap: 8 }}>
                    {!mine && <span className="chat-avatar">{initials}</span>}
                    <div className={`chat-bubble${mine ? ' mine' : ''}`} style={{ width: '50%', minWidth: 260, maxWidth: '100%', boxSizing: 'border-box' }}>
                      <div className="chat-bubble-meta">
                        <b>{mine ? 'You' : (item.sender || 'Member')}</b>
                        {!mine && <span className="pill gray" style={{ fontSize: 9.5, textTransform: 'capitalize' }}>{item.sender_type}</span>}
                        <span className="chat-time">{fmtDateTime(item.created_at)}</span>
                      </div>
                      <div className="chat-bubble-body">{item.body}</div>
                    </div>
                    {mine && <span className="chat-avatar" style={{ background: 'color-mix(in srgb, var(--primary) 18%, var(--card))', color: 'var(--primary)' }}>{youInitials}</span>}
                  </div>
                );
              })
              : <div className="empty" style={{ padding: '24px 16px' }}>No Bill observations or messages yet.</div>}
          </div>

          {messages.length > 5 && (
            <div style={{ padding: '10px 18px', borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'center' }}>
              <button type="button" className="btn sm" onClick={() => setShowAllMessages((show) => !show)}>
                {showAllMessages ? 'Show latest 5' : `Details · Show all chat (${messages.length})`}
              </button>
            </div>
          )}
        </div>
      )}

      <div className="card card-pad">
        <h3 className="card-title">Bill Activity Timeline</h3>
        <div className="card-sub">Separate audit log of actions, approvals, observations, and messages on this Tax Bill</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
          {approvals.filter((a) => a.acted_at).map((a) => (
            <div key={`appr-${a.level}`} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', padding: '9px 0', borderBottom: '1px dashed var(--border)' }}>
              <span className={`pill ${a.status === 'approved' ? 'green' : a.status === 'rejected' ? 'red' : 'gray'}`} style={{ textTransform: 'capitalize' }}>
                L{a.level} {a.status}
              </span>
              <span style={{ flex: 1, minWidth: 160 }}>
                {a.approver}{a.remarks ? ` — ${a.remarks}` : ''}
              </span>
              <span className="muted" style={{ fontSize: 12 }}>{fmtDateTime(a.acted_at)}</span>
            </div>
          ))}
          {events.map((e, i) => (
            <div key={e.id} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-start', padding: '9px 0', borderBottom: i < events.length - 1 ? '1px dashed var(--border)' : 'none' }}>
              <span className="pill blue" style={{ height: 'fit-content', textTransform: 'capitalize' }}>{e.action.replace(/_/g, ' ')}</span>
              <span style={{ flex: 1, minWidth: 160 }}>{e.description}</span>
              <span className="muted" style={{ fontSize: 12 }}>{fmtDateTime(e.created_at)}</span>
            </div>
          ))}
          {!events.length && !approvals.some((a) => a.acted_at) && (
            <div className="empty">No Bill activity recorded yet.</div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
