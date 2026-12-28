'use client';

import { useCallback, useEffect, useState } from 'react';
import Modal from '@/components/Modal';
import { apiGet, apiPost } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { confirmAction } from '@/lib/sweet-alert';
import { inr, fmtDate, fmtDateTime } from '@/lib/format';
import { IcChat, IcCheckCircle, IcHourglass, IcSend, IcXCircle } from '@/components/Icons';

const STATUS_PILL = {
  in_approval: 'amber',
  approved: 'green',
  returned_to_vendor: 'red',
  rejected: 'red',
};

const statusText = (s) => String(s || '—').replace(/_/g, ' ');

export default function EmbeddedTaxBillPanel({ taxBillId, onUpdated, hideActions = false }) {
  const { user } = useAuth();
  const toast = useToast();
  const [tb, setTb] = useState(null);
  const [messages, setMessages] = useState([]);
  const [events, setEvents] = useState([]);
  const [msg, setMsg] = useState('');
  const [msgKind, setMsgKind] = useState('message');
  const [showAll, setShowAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [sending, setSending] = useState(false);
  const [rejectModal, setRejectModal] = useState(false);
  const [rejectReason, setRejectReason] = useState('');

  const loadBill = useCallback(async (silent = false) => {
    if (!taxBillId) return;
    try {
      const data = await apiGet(`/tax-bills/${taxBillId}`, silent ? { silent: true } : undefined);
      setTb(data);
    } catch (e) {
      if (!silent) toast(errMsg(e), 'err');
    }
  }, [taxBillId, toast]);

  const loadThread = useCallback(async (abstractBillId, canObserve, silent = false) => {
    if (!abstractBillId || !canObserve) return;
    try {
      const data = await apiGet(`/bills/${abstractBillId}?scope=bill`, silent ? { silent: true } : undefined);
      setMessages(data.messages || []);
      setEvents(data.events || []);
    } catch { /* silent */ }
  }, []);

  useEffect(() => { loadBill(); }, [loadBill]);

  useEffect(() => {
    if (!tb?.abstract_bill_id || !tb?.can_observe) return;
    loadThread(tb.abstract_bill_id, tb.can_observe);
  }, [tb?.abstract_bill_id, tb?.can_observe, loadThread]);

  // Silent real-time polling for Tax Bill chat & status.
  useEffect(() => {
    if (!taxBillId || !tb?.abstract_bill_id || !tb?.can_observe) return undefined;
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      loadThread(tb.abstract_bill_id, tb.can_observe, true);
    }, 4000);
    return () => clearInterval(interval);
  }, [taxBillId, tb?.abstract_bill_id, tb?.can_observe, loadThread]);

  const act = async (decision, remarks = '') => {
    const level = tb.action_level || tb.current_level;
    if (decision === 'approve' && !(await confirmAction(`Approve Bill ${tb.bill_number} at Level ${level}?`, { confirmText: 'Approve Bill' }))) return;
    setBusy(true);
    try {
      const updated = await apiPost(`/tax-bills/${taxBillId}/act`, { decision, remarks });
      setTb(updated);
      setRejectModal(false);
      setRejectReason('');
      toast(
        decision === 'approve'
          ? updated.status === 'approved'
            ? 'Bill approved — sent to Accounts for payment'
            : `Bill approved at Level ${level}`
          : updated.status === 'returned_to_vendor'
            ? 'Bill returned to vendor for correction'
            : 'Bill returned to Level 1'
      );
      await loadThread(updated.abstract_bill_id, updated.can_observe, true);
      if (onUpdated) await onUpdated();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setBusy(false);
    }
  };

  const sendMsg = async () => {
    if (!msg.trim() || sending || !tb?.abstract_bill_id) return;
    setSending(true);
    try {
      await apiPost(`/bills/${tb.abstract_bill_id}/messages`, {
        body: msg.trim(),
        kind: msgKind,
        scope: 'bill',
      });
      setMsg('');
      await loadThread(tb.abstract_bill_id, tb.can_observe, true);
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setSending(false);
    }
  };

  if (!tb) {
    return (
      <div className="card card-pad mb14" style={{ textAlign: 'center', padding: 28 }}>
        <span className="spinner" /> Loading Bill details…
      </div>
    );
  }

  const approvals = tb.approvals || [];
  const currentApproval = tb.status === 'in_approval' ? approvals.find((a) => a.status === 'pending') : null;

  return (
    <>
      <div className="card mb14" style={{ padding: '14px 16px' }}>
        <div className="flex-between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
          <div style={{ minWidth: 0 }}>
            <h3 className="card-title flex" style={{ gap: 8, alignItems: 'center', margin: 0, flexWrap: 'wrap', fontSize: 14.5 }}>
              <span>Tax Bill</span>
              <span className="pill gray mono" style={{ fontSize: 11, overflowWrap: 'anywhere', whiteSpace: 'normal' }}>{tb.bill_number}</span>
              <span className={`pill ${STATUS_PILL[tb.status] || 'gray'}`} style={{ textTransform: 'capitalize', fontSize: 11 }}>
                {statusText(tb.status)}
              </span>
            </h3>
          </div>

          {!hideActions && (
            <div className="flex" style={{ gap: 6, flexWrap: 'wrap' }}>
              {tb.can_approve && (
                <button type="button" className="btn sm green" disabled={busy} onClick={() => act('approve')}>
                  <IcCheckCircle /> Approve Bill (L{tb.action_level || tb.current_level})
                </button>
              )}
              {tb.can_reject && (
                <button type="button" className="btn sm danger-solid" disabled={busy} onClick={() => { setRejectReason(''); setRejectModal(true); }}>
                  <IcXCircle /> Reject Bill
                </button>
              )}
            </div>
          )}
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(min(130px, 100%), 1fr))',
            gap: 8,
          }}
        >
          {[
            ['Invoice No.', tb.invoice_number || '—', true, false],
            ['Invoice Date', fmtDate(tb.invoice_date), false, false],
            ['Taxable', inr(tb.taxable_amount), false, false],
            ['GST', inr(tb.gst_amount), false, false],
            ['Total Amount', inr(tb.total_amount), false, true],
            ['Current Level', tb.current_level ? `Level ${tb.current_level}` : '—', false, false],
          ].map(([label, val, mono, accent]) => (
            <div
              key={label}
              style={{
                padding: '8px 10px',
                borderRadius: 9,
                border: `1px solid ${accent ? 'color-mix(in srgb, var(--primary) 42%, var(--border))' : 'var(--border)'}`,
                background: accent ? 'color-mix(in srgb, var(--primary) 9%, var(--surface-subtle))' : 'var(--surface-subtle)',
                minWidth: 0,
              }}
            >
              <div className="muted" style={{ fontSize: 10.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em' }}>{label}</div>
              <div
                className={mono ? 'mono strong' : 'strong'}
                style={{ fontSize: 13, marginTop: 2, color: accent ? 'var(--primary)' : 'var(--text)', overflowWrap: 'anywhere' }}
              >
                {val}
              </div>
            </div>
          ))}
        </div>

        {approvals.length > 0 && (
          <div style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border)', display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
            <span className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Approval Flow
            </span>
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              {approvals.map((a, idx) => {
                const isCurrent = currentApproval?.level === a.level;
                const badgeColor = a.status === 'approved' ? 'var(--green)' : a.status === 'rejected' ? 'var(--red)' : isCurrent ? 'var(--primary)' : 'var(--text-3)';
                return (
                  <div key={a.level} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <div
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: 6,
                        padding: '4px 10px',
                        borderRadius: 999,
                        border: `1px solid ${isCurrent ? 'color-mix(in srgb, var(--primary) 50%, var(--border))' : 'var(--border)'}`,
                        background: isCurrent ? 'color-mix(in srgb, var(--primary) 10%, var(--surface-subtle))' : 'var(--surface-subtle)',
                        fontSize: 12,
                      }}
                    >
                      <span
                        style={{
                          width: 18,
                          height: 18,
                          borderRadius: 999,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: 10,
                          fontWeight: 800,
                          background: isCurrent ? 'var(--primary)' : a.status === 'approved' ? 'var(--green-soft)' : a.status === 'rejected' ? 'var(--red-soft)' : 'var(--surface-muted)',
                          color: isCurrent ? '#15151d' : badgeColor,
                        }}
                      >
                        {a.level}
                      </span>
                      <b>{a.approver || '—'}</b>
                      <span style={{ fontSize: 10.5, fontWeight: 600, color: badgeColor, textTransform: 'capitalize' }}>
                        {isCurrent ? 'Pending' : a.status}
                      </span>
                    </div>
                    {idx < approvals.length - 1 && <span className="muted" aria-hidden="true" style={{ fontSize: 12 }}>→</span>}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {tb.can_observe && (
        <div className="card chat-card mb14" id="embedded-bill-chat">
          <div className="chat-card-head">
            <div>
              <h3 className="card-title flex" style={{ gap: 8, alignItems: 'center' }}>
                <IcChat />
                <span>Bill Observations &amp; Chat</span>
                <span className="chat-live-badge"><i className="chat-live-dot" /> Live</span>
              </h3>
              <div className="card-sub" style={{ marginBottom: 0 }}>
                Separate from Abstract chat. Only Bill observations and messages appear here.
              </div>
            </div>
            {messages.length > 5 && (
              <button className="btn xs" type="button" onClick={() => setShowAll((s) => !s)}>
                {showAll ? 'Show latest 5' : `Details · Show all (${messages.length})`}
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
                maxLength={2000}
                placeholder={msgKind === 'observation' ? 'Write a new Bill observation…' : 'Write a Bill message…'}
                value={msg}
                onChange={(e) => setMsg(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && msg.trim() && sendMsg()}
              />
              <button type="button" className={`btn ${msgKind === 'observation' ? 'warning' : 'primary'}`} disabled={sending || !msg.trim()} onClick={sendMsg}>
                {sending ? <span className="spinner" /> : <><IcSend /> {msgKind === 'observation' ? 'Add' : 'Send'}</>}
              </button>
            </div>
          </div>

          <div className="chat-thread" style={{ maxHeight: 420, overflowY: 'auto', padding: '14px 16px', gap: 10 }}>
            {messages.length
              ? (showAll ? messages : messages.slice(0, 5)).map((item) => {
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
              <button type="button" className="btn sm" onClick={() => setShowAll((s) => !s)}>
                {showAll ? 'Show latest 5' : `Details · Show all chat (${messages.length})`}
              </button>
            </div>
          )}
        </div>
      )}

      {events.length > 0 && (
        <div className="card card-pad mb14">
          <h3 className="card-title">Bill Activity Timeline</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
            {events.map((e, i) => (
              <div key={e.id} style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'flex-start', padding: '9px 0', borderBottom: i < events.length - 1 ? '1px dashed var(--border)' : 'none' }}>
                <span className="pill blue" style={{ height: 'fit-content', textTransform: 'capitalize' }}>{e.action.replace(/_/g, ' ')}</span>
                <span style={{ flex: 1, minWidth: 160 }}>{e.description}</span>
                <span className="muted" style={{ fontSize: 12 }}>{fmtDateTime(e.created_at)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {rejectModal && (
        <Modal
          title={`Reject Bill — ${tb.bill_number}`}
          onClose={() => !busy && setRejectModal(false)}
          footer={(
            <>
              <button type="button" className="btn" disabled={busy} onClick={() => setRejectModal(false)}>Cancel</button>
              <button type="button" className="btn danger" disabled={busy || !rejectReason.trim()} onClick={() => act('reject', rejectReason.trim())}>
                {busy ? <span className="spinner" /> : 'Reject Bill'}
              </button>
            </>
          )}
        >
          <p className="hint" style={{ marginTop: 0 }}>Enter a reason for rejecting this Bill. Maximum 500 characters.</p>
          <textarea className="input" rows={4} maxLength={500} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Why is this Bill being rejected?" />
        </Modal>
      )}
    </>
  );
}
