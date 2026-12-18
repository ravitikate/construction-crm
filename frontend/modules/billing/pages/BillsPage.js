'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import EntityDetailsLink from '@/components/EntityDetailsLink';
import Modal from '@/components/Modal';
import { apiGet, apiPost } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { inr, fmtDate } from '@/lib/format';
import { IcChat, IcCheckCircle, IcDownload, IcEdit, IcEye, IcHold, IcHourglass, IcPlus, IcXCircle } from '@/components/Icons';
import { confirmAction } from '@/lib/sweet-alert';

/** Per-approver work status exactly like image-10: hourglass = pending, green check = approved, ✕ = rejected, bold = current. */
function WorkStatus({ bill }) {
  const chain = bill.approval_chain || [];
  if (!chain.length) {
    if (bill.status === 'draft') return <span className="pill gray">Draft — not submitted</span>;
    return <span className="muted">—</span>;
  }
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {chain.map((a, i) => {
        const isCurrent = bill.status === 'in_approval' && a.status === 'pending' && (bill.current_approver === a.approver || chain.findIndex((x) => x.status === 'pending') === i);
        return (
          <span key={i} className="ws-line" title={a.remarks || ''}>
            {a.status === 'skipped'
              ? <span className="pill gray">Skipped</span>
              : a.status === 'approved'
              ? <IcCheckCircle size={15} style={{ color: 'var(--green)' }} />
              : a.status === 'rejected'
                ? <IcXCircle size={15} style={{ color: 'var(--red)' }} />
                : <IcHourglass size={15} style={{ color: isCurrent ? 'var(--text-2)' : 'var(--text-3)' }} />}
            <span style={{ fontWeight: isCurrent ? 800 : 500 }}>{a.approver || `Level ${a.level}`}</span>
          </span>
        );
      })}
    </div>
  );
}

function TaxBillWorkStatus({ bill }) {
  const chain = bill.approvals || [];
  const currentApproval = bill.status === 'in_approval'
    ? chain.find((approval) => approval.status === 'pending' && Number(approval.level) === Number(bill.current_level))
      || chain.find((approval) => approval.status === 'pending')
    : null;

  return (
    <div>
      <span className={`pill ${bill.status === 'approved' ? 'green' : bill.status === 'rejected' ? 'red' : 'amber'}`}>{bill.status}</span>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 4 }}>
        {chain.map((approval) => {
          const isCurrent = currentApproval?.level === approval.level;
          const isWaiting = approval.status === 'pending' && !isCurrent;
          return (
            <span key={approval.level} className="ws-line" style={{ fontWeight: isCurrent ? 800 : 500 }}>
              {approval.status === 'approved'
                ? <IcCheckCircle size={15} style={{ color: 'var(--green)' }} />
                : approval.status === 'rejected'
                  ? <IcXCircle size={15} style={{ color: 'var(--red)' }} />
                  : <IcHourglass size={15} style={{ color: isCurrent ? 'var(--amber)' : 'var(--text-3)' }} />}
              <span>Level {approval.level}: {approval.approver || 'Approver'}</span>
              {isCurrent && <span className="pill amber" style={{ fontSize: 10 }}>Current</span>}
              {isWaiting && <span className="muted" style={{ fontSize: 10 }}>waiting</span>}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export default function BillsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const [bills, setBills] = useState([]);
  const [taxBills, setTaxBills] = useState([]);
  const [abstractMeta, setAbstractMeta] = useState(null);
  const [taxMeta, setTaxMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [view, setView] = useState('abstract');
  const [status, setStatus] = useState('');
  const [search, setSearch] = useState('');
  const [chatBill, setChatBill] = useState(null);
  const [chatLoading, setChatLoading] = useState(false);
  const [readChats, setReadChats] = useState({});
  const [rejectingBill, setRejectingBill] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [actingBillId, setActingBillId] = useState(null);
  const actingRef = useRef(false);
  const isVendor = user?.user_type === 'vendor';

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ page: String(page) });
      if (status) qs.set('status', status);
      if (search) qs.set('search', search);
      const [a, t] = await Promise.all([apiGet(`/bills?${qs}`), apiGet(`/tax-bills?${qs}`)]);
      setBills(a.data || []);
      setTaxBills(t.data || []);
      setAbstractMeta(a);
      setTaxMeta(t);
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [page, search, status, toast]);

  useEffect(() => { load(); }, [load]);
  const filtered = bills;
  const totals = filtered.reduce((a, b) => ({
    net: a.net + (b.status === 'approved' ? b.net_payable : 0),
    pend: a.pend + (b.status !== 'approved' && b.status !== 'rejected' ? b.net_payable : 0),
  }), { net: 0, pend: 0 });

  const openChat = async (b) => { setChatLoading(true); setChatBill({ ...b, messages: [] }); try { const d = await apiGet(`/bills/${b.id}`); setChatBill({ ...b, messages: d.messages || [] }); setReadChats(v=>({...v,[b.id]:true})); } catch(e) { toast(errMsg(e),'err'); } finally { setChatLoading(false); } };

  const actOnBill = async (bill, decision, remarks = '') => {
    if (actingRef.current) return;
    if (decision === 'approve' && !(await confirmAction(`Approve ${bill.abstract_number} at the current approval level?`, { confirmText: 'Approve' }))) return;
    actingRef.current = true;
    setActingBillId(bill.id);
    try {
      await apiPost(`/bills/${bill.id}/act`, { decision, remarks });
      toast(decision === 'approve' ? 'Bill approved' : 'Bill rejected — vendor notified');
      setRejectingBill(null);
      setRejectReason('');
      await load();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      actingRef.current = false;
      setActingBillId(null);
    }
  };

  return (
    <AppShell title="Bills & Abstract" crumbs={<><b>Home</b> • Bills</>}>
      <div className="page-head">
        <div>
          <h1>Abstract / RA Bills</h1>
          <span className="sub">{isVendor ? 'Track every bill you have raised — live status, approvals, observations & payments' : 'Use row actions to add debit details or approve/reject bills awaiting your review. Open a bill for full details.'}</span>
        </div>
        <div className="actions">
          <input className="input" style={{ width: 220 }} placeholder="Search abstract no. / vendor…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <SearchableSelect className="input" style={{ width: 150 }} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All status</option><option value="draft">Draft</option><option value="in_approval">In Approval</option><option value="approved">Approved</option><option value="rejected">Rejected</option>
          </SearchableSelect>
          {isVendor && view === 'abstract' && <button className="btn primary" onClick={() => router.push('/work-orders')}><IcPlus /> Create Abstract</button>}
        </div>
      </div>

      <div className="seg" style={{marginBottom:14}}>
        <button type="button" className={view==='abstract'?'on':''} onClick={()=>{setView('abstract');setPage(1);}}>Abstract ({bills.length} shown)</button>
        <button type="button" className={view==='bill'?'on':''} onClick={()=>{setView('bill');setPage(1);}}>Bill ({taxBills.length} shown)</button>
      </div>
      {view === 'bill' ? <div className="card"><div className="table-wrap"><table className="tbl"><thead><tr><th>Bill Number</th><th>Tax Invoice No.</th><th>Project / Subproject</th><th>Vendor</th><th>Date</th><th className="num">Amount</th><th>Approval / Current status</th><th></th></tr></thead><tbody>
        {taxBills.map(b=><tr key={b.id}><td><b className="mono">{b.bill_number}</b></td><td>{b.invoice_number}</td><td>{b.project||'—'} / {b.subproject||'—'}</td><td>{b.vendor||'—'}</td><td>{fmtDate(b.invoice_date)}</td><td className="num">{inr(b.total_amount)}</td><td><TaxBillWorkStatus bill={b} /></td><td><Link className="btn xs icon-action primary" href={`/tax-bills/${b.id}`} title="Open tax bill" aria-label="Open tax bill"><IcEye /></Link></td></tr>)}
        {!taxBills.length&&<tr><td colSpan={8}><div className="empty">No tax Bills submitted yet. Approved Abstracts appear here after the vendor submits a tax invoice.</div></td></tr>}
      </tbody></table></div><PaginationControls meta={taxMeta} itemCount={taxBills.length} onPageChange={setPage} /></div> : <>
      <div className="stat-grid">
        <div className="stat"><div className="lbl">Bills shown</div><div className="val">{filtered.length}</div></div>
        <div className="stat green"><div className="lbl">Approved — this page</div><div className="val" style={{ fontSize: 18 }}>{inr(totals.net)}</div></div>
        <div className="stat amber"><div className="lbl">In pipeline — this page</div><div className="val" style={{ fontSize: 18 }}>{inr(totals.pend)}</div></div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table className="tbl bills-tbl">
            <thead>
              <tr>
                <th style={{ width: 34 }}>#</th>
                <th>Bill Number</th>
                <th>Project</th>
                {!isVendor && <th>Vendor</th>}
                <th>Bill Date</th>
                <th className="num">Total</th>
                <th style={{ width: 210 }}>Work Status</th>
                <th>Debit Details</th>
                <th>Observation</th>
                <th style={{ width: 250 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((b, idx) => {
                const paid = Number(b.paid_amount) || 0;
                const unp = Math.max(0, (Number(b.net_payable) || 0) - paid);
                const obs = Number(b.observations_count) || 0;
                const canApprove = b.status === 'in_approval' && (user?.is_admin || Number(b.current_approver_id) === Number(user?.id));
                const canEditDebit = (b.status === 'in_approval' && (user?.is_admin || hasPerm(user, 'bills', 'debit')))
                  || (b.status === 'approved' && (user?.is_admin || hasPerm(user, 'payments', 'create')));
                const hasDebitDetails = b.has_debit || Number(b.open_hold_amount) > 0 || Number(b.advance_recovery) > 0;
                return (
                  <tr key={b.id}>
                    <td className="muted">{idx + 1}</td>
                    <td>
                      <Link className="hl-link mono" href={`/bills/${b.id}`} style={{ fontSize: 12.5 }}>{b.abstract_number}</Link>
                      <div className="muted" style={{ fontSize: 11 }}>RA-{b.ra_no}</div>
                    </td>
                    <td>
                      {b.work_order?.project_id
                        ? <EntityDetailsLink entity="project" className="hl-link" href={`/projects/${b.work_order.project_id}`}><span className="strong">{b.work_order?.project}</span></EntityDetailsLink>
                        : <span className="strong">{b.work_order?.project}</span>}
                      <div className="muted" style={{ fontSize: 11 }}>
                        {b.work_order?.subproject_id
                          ? <EntityDetailsLink entity="subproject" className="hl-link" href={`/subprojects/${b.work_order.subproject_id}`} style={{ fontWeight: 500 }}>{b.work_order?.subproject}</EntityDetailsLink>
                          : b.work_order?.subproject}
                      </div>
                    </td>
                    {!isVendor && <td>{b.work_order?.vendor}</td>}
                    <td>{fmtDate(b.bill_date)}</td>
                    <td className="num">
                      <div style={{ color: unp > 0 ? 'var(--red)' : 'var(--green)', fontWeight: 700, fontSize: 12.5 }}>Unpaid: {inr(unp)}</div>
                      <div style={{ color: 'var(--green)', fontWeight: 600, fontSize: 12 }}>Paid: {inr(paid)}</div>
                    </td>
                    <td><WorkStatus bill={b} /></td>
                    <td style={{ textAlign: 'center' }}>
                      {canEditDebit
                        ? <button className="btn xs icon-action" title={hasDebitDetails ? 'Edit debit details' : 'Add debit details'} aria-label={hasDebitDetails ? 'Edit debit details' : 'Add debit details'} onClick={() => router.push(`/bills/${b.id}?debit=1`)}>{hasDebitDetails ? <IcEdit /> : <IcPlus />}</button>
                        : hasDebitDetails
                          ? <button className={`debit-badge ${b.open_hold_amount > 0 && !b.has_debit ? 'hold' : ''}`} title={b.open_hold_amount > 0 && !b.has_debit ? 'View hold details' : 'View debit details'} aria-label={b.open_hold_amount > 0 && !b.has_debit ? 'View hold details' : 'View debit details'} onClick={() => router.push(`/bills/${b.id}`)}>{b.open_hold_amount > 0 && !b.has_debit ? <IcHold /> : <IcEye />}</button>
                          : <span className="muted">No debit</span>}
                    </td>
                    <td style={{ textAlign: 'center' }}>
                      <button className="obs-btn" onClick={() => openChat(b)} title={`Open chat; ${Math.max(0, Number(b.messages_count||0)-(readChats[b.id]?Number(b.messages_count||0):0))} unread`}>
                        <IcChat size={17} />
                        <span className={`obs-badge ${obs === 0 ? 'zero' : ''}`}>{Math.max(0, Number(b.messages_count||0)-(readChats[b.id]?Number(b.messages_count||0):0))}</span>
                      </button>
                    </td>
                    <td>
                      <div className="flex" style={{ gap: 5, flexWrap: 'wrap' }}>
                        <button className="btn xs icon-action" title={isVendor && b.status === 'draft' ? 'Review and submit bill' : 'Open bill details'} aria-label={isVendor && b.status === 'draft' ? 'Review and submit bill' : 'Open bill details'} onClick={() => router.push(`/bills/${b.id}`)}><IcEye /></button>
                        {canApprove && (
                          <>
                            <button className="btn xs green icon-action" aria-label="Approve bill" title="Approve bill" disabled={actingBillId !== null} onClick={() => actOnBill(b, 'approve')}><IcCheckCircle /></button>
                            <button className="btn xs danger icon-action" aria-label="Reject bill" title="Reject bill" disabled={actingBillId !== null} onClick={() => { setRejectingBill(b); setRejectReason(''); }}><IcXCircle /></button>
                          </>
                        )}
                        <button className="btn xs icon-action" aria-label="Download top sheet PDF" title="Print / download top sheet PDF" onClick={() => window.open(`/bills/${b.id}?print=1`, '_blank')}><IcDownload /></button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {filtered.length === 0 && <tr><td colSpan={10}><div className="empty"><div className="big">🧾</div>No bills found</div></td></tr>}
            </tbody>
          </table>
        </div>
        <PaginationControls meta={abstractMeta} itemCount={filtered.length} onPageChange={setPage} />
      </div>
      {chatBill && <Modal title={`Chat — ${chatBill.abstract_number}`} onClose={()=>setChatBill(null)} footer={<button className="btn" onClick={()=>{setChatBill(null);router.push(`/bills/${chatBill.id}?tab=chat`)}}>Open full thread</button>}>
        {chatLoading ? <div className="empty"><span className="spinner"/> Loading chat…</div> : <div style={{maxHeight:420,overflowY:'auto'}}>
          {(chatBill.messages||[]).length ? (chatBill.messages||[]).map(m=><div key={m.id} className="card card-pad mb8"><div className="flex-between"><b>{m.sender||m.sender_name||'Member'}</b><span className="hint">{fmtDate(m.created_at)}</span></div><div style={{whiteSpace:'pre-wrap',marginTop:6}}>{m.body}</div></div>) : <div className="empty">No chat messages yet.</div>}
        </div>}
      </Modal>}
      {rejectingBill && (
        <Modal title={`Reject ${rejectingBill.abstract_number}`} onClose={() => setRejectingBill(null)}
          footer={<><button className="btn" disabled={actingBillId !== null} onClick={() => setRejectingBill(null)}>Cancel</button>
            <button className="btn danger" disabled={actingBillId !== null || !rejectReason.trim()} onClick={() => actOnBill(rejectingBill, 'reject', rejectReason.trim())}>
              {actingBillId === rejectingBill.id ? <span className="spinner" /> : 'Reject bill'}
            </button></>}>
          <p className="hint" style={{ marginTop: 0 }}>Enter a reason for rejecting this bill. The vendor will be notified. Maximum 500 characters.</p>
          <textarea className="input" rows={4} maxLength={500} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Why is this bill being rejected?" />
        </Modal>
      )}
      </>}
    </AppShell>
  );
}
