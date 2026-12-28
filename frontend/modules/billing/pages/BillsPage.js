'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { Fragment, useEffect, useState, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import EntityDetailsLink from '@/components/EntityDetailsLink';
import Modal from '@/components/Modal';
import { useExpandableRows, RowToggle } from '@/components/DataTableControls';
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
  const statusText = bill.status === 'returned_to_vendor'
    ? 'Returned to vendor'
    : bill.status.replaceAll('_', ' ');

  return (
    <div>
      <span className={`pill ${bill.status === 'approved' ? 'green' : bill.status === 'rejected' ? 'red' : 'amber'}`}>{statusText}</span>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 2, marginTop: 4 }}>
        {chain.map((approval) => {
          const isCurrent = currentApproval?.level === approval.level;
          const isWaiting = approval.status === 'pending' && !isCurrent;
          return (
            <span key={approval.level} className="ws-line" style={{ fontWeight: isCurrent ? 800 : 500 }}>
              {approval.status === 'skipped'
                ? <span className="pill gray">Skipped</span>
                : approval.status === 'approved'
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

export default function BillsPage({ embedded = false, defaultProjectId = '', defaultSubprojectId = '', defaultView = 'abstract', readOnly = false } = {}) {
  const { user } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const rowExp = useExpandableRows();
  const taxExp = useExpandableRows();
  const [bills, setBills] = useState([]);
  const [taxBills, setTaxBills] = useState([]);
  const [abstractMeta, setAbstractMeta] = useState(null);
  const [taxMeta, setTaxMeta] = useState(null);
  const [absCounts, setAbsCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [taxCounts, setTaxCounts] = useState({ pending: 0, approved: 0, rejected: 0 });
  const [page, setPage] = useState(1);
  const [view, setView] = useState(defaultView);
  const [status, setStatus] = useState('');
  const [bucket, setBucket] = useState('pending'); // 'pending' | 'approved' | 'rejected'
  const [search, setSearch] = useState('');
  const [readChats, setReadChats] = useState({});
  const [rejectingBill, setRejectingBill] = useState(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectingTaxBill, setRejectingTaxBill] = useState(null);
  const [taxRejectReason, setTaxRejectReason] = useState('');
  const [actingBillId, setActingBillId] = useState(null);
  const actingRef = useRef(false);
  const autoSwitchedRef = useRef(false);
  const isVendor = user?.user_type === 'vendor';

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ page: String(page) });
      if (defaultProjectId) qs.set('project_id', String(defaultProjectId));
      if (defaultSubprojectId) qs.set('subproject_id', String(defaultSubprojectId));
      if (search) qs.set('search', search);

      const effectiveStatus = status || (view === 'abstract'
        ? (bucket === 'pending' ? 'draft,in_approval' : bucket === 'approved' ? 'abstract_approved,approved' : 'rejected')
        : (bucket === 'pending' ? 'in_approval' : bucket === 'approved' ? 'approved' : 'returned_to_vendor,rejected'));
      qs.set('status', effectiveStatus);

      // Fetch ONLY the active view + status bucket from the server to reduce load time & payload.
      if (view === 'abstract') {
        const a = await apiGet(`/bills?${qs}`);
        setBills(a.data || []);
        setAbstractMeta(a);
        if (a.counts) setAbsCounts(a.counts);
        // On initial load, if Abstract Pending is 0, automatically switch to Bill Pending.
        if (!autoSwitchedRef.current && bucket === 'pending' && !status && !search && (a.counts?.pending ?? (a.data || []).length) === 0) {
          autoSwitchedRef.current = true;
          setView('bill');
          return;
        }
        autoSwitchedRef.current = true;
      } else {
        autoSwitchedRef.current = true;
        const t = await apiGet(`/tax-bills?${qs}`);
        setTaxBills(t.data || []);
        setTaxMeta(t);
        if (t.counts) setTaxCounts(t.counts);
      }
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [page, search, status, view, bucket, defaultProjectId, defaultSubprojectId, toast]);

  useEffect(() => { load(); }, [load]);
  const visibleBills = bills;
  const visibleTaxBills = taxBills;
  const filtered = visibleBills;
  const totals = filtered.reduce((a, b) => ({
    net: a.net + (b.status === 'approved' || b.status === 'abstract_approved' ? b.net_payable : 0),
    pend: a.pend + (b.status !== 'approved' && b.status !== 'abstract_approved' && b.status !== 'rejected' ? b.net_payable : 0),
  }), { net: 0, pend: 0 });

  const openChat = (bill) => {
    setReadChats((v) => ({ ...v, [bill.id]: true }));
    router.push(`/bills/${bill.id}?tab=chat`);
  };

  const actOnBill = async (bill, decision, remarks = '') => {
    if (actingRef.current) return;
    if (decision === 'approve' && !(await confirmAction(`Approve abstract ${bill.abstract_number} at the current approval level?`, { confirmText: 'Approve Abstract' }))) return;
    if (decision === 'reject' && !(await confirmAction(`Reject abstract ${bill.abstract_number}? The vendor will be notified with the rejection reason.`, { confirmText: 'Reject Abstract', danger: true }))) return;
    actingRef.current = true;
    setActingBillId(bill.id);
    try {
      await apiPost(`/bills/${bill.id}/act`, { decision, remarks });
      toast(decision === 'approve' ? 'Abstract approved — vendor can submit the tax invoice' : 'Abstract rejected — vendor notified');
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

  const actOnTaxBill = async (bill, decision, remarks = '') => {
    if (actingRef.current) return;
    if (decision === 'approve' && !(await confirmAction(`Approve Bill ${bill.bill_number} at Level ${bill.action_level || bill.current_level}?`, { confirmText: 'Approve Bill' }))) return;
    if (decision === 'reject' && !(await confirmAction(`Reject Bill ${bill.bill_number} at Level ${bill.action_level || bill.current_level}? It will be returned for the appropriate correction or review.`, { confirmText: 'Reject Bill', danger: true }))) return;
    actingRef.current = true;
    setActingBillId(`tax-${bill.id}`);
    try {
      const updated = await apiPost(`/tax-bills/${bill.id}/act`, { decision, remarks });
      toast(decision === 'approve'
        ? updated.status === 'approved' ? 'Bill approved — sent to Accounts for payment' : 'Bill approved at this level'
        : updated.status === 'returned_to_vendor' ? 'Bill returned to the vendor for correction' : 'Bill returned to Level 1');
      setRejectingTaxBill(null);
      setTaxRejectReason('');
      await load();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      actingRef.current = false;
      setActingBillId(null);
    }
  };

  const content = (
    <>
      <div className="page-head">
        <div>
          {embedded ? <h3 className="card-title" style={{ margin: 0 }}>Abstract / RA Bills</h3> : <h1>Abstract / RA Bills</h1>}
          <span className="sub">{readOnly ? 'Combined abstracts and bills across all towers (read-only). Select a tower to act or create.' : (isVendor ? 'Track every bill you have raised — live status, approvals, observations & payments' : 'Use row actions to add debit details or approve/reject bills awaiting your review. Open a bill for full details.')}</span>
        </div>
        <div className="actions">
          <input className="input" style={{ width: 220 }} placeholder="Search abstract no. / vendor…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <SearchableSelect className="input" style={{ width: 150 }} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }}>
            <option value="">All status</option><option value="draft">Draft</option><option value="in_approval">In Approval</option><option value="approved">Approved</option><option value="rejected">Rejected</option>
          </SearchableSelect>
          {!readOnly && isVendor && view === 'abstract' && <button className="btn primary" onClick={() => router.push('/work-orders')}><IcPlus /> Create Abstract</button>}
        </div>
      </div>

      <div className="flex-between" style={{ marginBottom: 14, flexWrap: 'wrap', gap: 10 }}>
        <div className="seg">
          <button type="button" className={view === 'abstract' ? 'on' : ''} onClick={() => { setView('abstract'); setStatus(''); setPage(1); }}>
            Abstract
          </button>
          <button type="button" className={view === 'bill' ? 'on' : ''} onClick={() => { setView('bill'); setStatus(''); setPage(1); }}>
            Bill
          </button>
        </div>
        <div className="seg">
          <button type="button" className={bucket === 'pending' ? 'on' : ''} onClick={() => { setBucket('pending'); setStatus(''); setPage(1); }}>
            Pending ({view === 'abstract' ? absCounts.pending : taxCounts.pending})
          </button>
          <button type="button" className={bucket === 'approved' ? 'on' : ''} onClick={() => { setBucket('approved'); setStatus(''); setPage(1); }}>
            Approved ({view === 'abstract' ? absCounts.approved : taxCounts.approved})
          </button>
          <button type="button" className={bucket === 'rejected' ? 'on' : ''} onClick={() => { setBucket('rejected'); setStatus(''); setPage(1); }}>
            {view === 'bill' ? 'Returned / Rejected' : 'Rejected'} ({view === 'abstract' ? absCounts.rejected : taxCounts.rejected})
          </button>
        </div>
      </div>
      {view === 'bill' ? <div className="card"><div className="table-wrap"><table className="tbl responsive-tbl"><thead><tr><th>Bill / Invoice</th><th className="col-extra">Project / Vendor</th><th className="col-extra" style={{ whiteSpace: 'nowrap' }}>Date</th><th className="num" style={{ whiteSpace: 'nowrap' }}>Amount</th><th className="col-extra">Approval Status</th><th className="col-extra" style={{ width: 92 }}>Actions</th></tr></thead><tbody>
        {visibleTaxBills.map((b) => {
          const open = taxExp.isOpen(b.id);
          const billHref = b.abstract_bill_id ? `/bills/${b.abstract_bill_id}` : `/tax-bills/${b.id}`;
          const actions = (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, auto)', gap: 5, justifyContent: 'start' }}>
              {!readOnly && b.can_approve && (
                <button className="btn xs green icon-action" title="Approve Bill" aria-label="Approve Bill" disabled={actingBillId !== null} onClick={() => actOnTaxBill(b, 'approve')}>
                  <IcCheckCircle />
                </button>
              )}
              {!readOnly && b.can_reject && (
                <button className="btn xs danger-solid icon-action" title="Reject Bill" aria-label="Reject Bill" disabled={actingBillId !== null} onClick={() => { setRejectingTaxBill(b); setTaxRejectReason(''); }}>
                  <IcXCircle />
                </button>
              )}
              {!readOnly && b.can_observe && (
                <Link className="btn xs warning icon-action" href={`${billHref}?tab=bill`} title="Bill observations & chat" aria-label="Bill observations & chat">
                  <IcChat size={14} />
                </Link>
              )}
              {!readOnly && b.can_debit && b.abstract_bill_id && (
                <Link className="btn xs icon-action" href={`/bills/${b.abstract_bill_id}?tab=bill&debit=1`} title="Add / edit debit details" aria-label="Add / edit debit details">
                  <IcEdit />
                </Link>
              )}
              <Link className="btn xs primary icon-action" href={billHref} title="Open bill details" aria-label="Open bill details">
                <IcEye />
              </Link>
            </div>
          );
          return (
            <Fragment key={b.id}>
              <tr className={open ? 'row-expanded' : undefined}>
                <td>
                  <div className="row-primary-cell">
                    <RowToggle open={open} onClick={() => taxExp.toggle(b.id)} label={b.bill_number} />
                    <div className="row-primary-link" style={{ minWidth: 0 }}>
                      <Link className="hl-link mono" style={{ fontSize: 12, overflowWrap: 'anywhere' }} href={billHref}>{b.bill_number}</Link>
                      <div className="flex" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 3 }}>
                        {b.invoice_number && <span className="muted" style={{ fontSize: 11.5 }}>Inv: {b.invoice_number}</span>}
                        {(() => {
                          const cur = b.status === 'in_approval' ? (b.approvals || []).find((a) => a.status === 'pending') : null;
                          const pill = b.status === 'approved' ? 'green' : b.status === 'in_approval' ? 'amber' : 'red';
                          const text = cur
                            ? `In Approval · L${cur.level} ${cur.approver || ''}`.trim()
                            : String(b.status || '').replace(/_/g, ' ');
                          return <span className={`pill ${pill}`} style={{ fontSize: 10, padding: '1px 7px', textTransform: 'capitalize' }}>{text}</span>;
                        })()}
                      </div>
                    </div>
                  </div>
                </td>
                <td className="col-extra">
                  <div className="strong" style={{ fontSize: 12.5 }}>{b.project || '—'} / {b.subproject || '—'}</div>
                  <div className="muted" style={{ fontSize: 11.5 }}>{b.vendor || '—'}</div>
                </td>
                <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{fmtDate(b.invoice_date)}</td>
                <td className="num strong" style={{ whiteSpace: 'nowrap' }}>{inr(b.total_amount)}</td>
                <td className="col-extra"><TaxBillWorkStatus bill={b} /></td>
                <td className="col-extra">{actions}</td>
              </tr>
              {open && (
                <tr className="row-detail">
                  <td colSpan={6}>
                    <div className="row-detail-grid">
                      <div className="row-detail-item"><span>Tax Invoice No.</span><b>{b.invoice_number || '—'}</b></div>
                      <div className="row-detail-item"><span>Date</span><b>{fmtDate(b.invoice_date)}</b></div>
                      <div className="row-detail-item"><span>Project / Subproject</span><b>{b.project || '—'} / {b.subproject || '—'}</b></div>
                      <div className="row-detail-item"><span>Vendor</span><b>{b.vendor || '—'}</b></div>
                      <div className="row-detail-item"><span>Status</span><TaxBillWorkStatus bill={b} /></div>
                      <div className="row-detail-item">
                        <span>Actions</span>
                        <div className="flex" style={{ gap: 6, flexWrap: 'wrap', marginTop: 2 }}>
                          {!readOnly && b.can_approve && (
                            <button className="btn xs green icon-action" title="Approve Bill" aria-label="Approve Bill" disabled={actingBillId !== null} onClick={() => actOnTaxBill(b, 'approve')}>
                              <IcCheckCircle />
                            </button>
                          )}
                          {!readOnly && b.can_reject && (
                            <button className="btn xs danger-solid icon-action" title="Reject Bill" aria-label="Reject Bill" disabled={actingBillId !== null} onClick={() => { setRejectingTaxBill(b); setTaxRejectReason(''); }}>
                              <IcXCircle />
                            </button>
                          )}
                          {!readOnly && b.can_observe && (
                            <Link className="btn xs warning icon-action" href={`${billHref}?tab=bill`} title="Bill observations & chat" aria-label="Bill observations & chat">
                              <IcChat size={14} />
                            </Link>
                          )}
                          {!readOnly && b.can_debit && b.abstract_bill_id && (
                            <Link className="btn xs icon-action" href={`/bills/${b.abstract_bill_id}?tab=bill&debit=1`} title="Add / edit debit details" aria-label="Add / edit debit details">
                              <IcEdit />
                            </Link>
                          )}
                          <Link className="btn xs primary icon-action" href={billHref} title="Open bill details" aria-label="Open bill details">
                            <IcEye />
                          </Link>
                        </div>
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
        {!visibleTaxBills.length && <tr><td colSpan={6}><div className="empty">{bucket === 'all' ? 'No tax Bills submitted yet. Approved Abstracts appear here after the vendor submits a tax invoice.' : `No ${bucket} tax Bills found.`}</div></td></tr>}
      </tbody></table></div><PaginationControls meta={taxMeta} itemCount={visibleTaxBills.length} onPageChange={setPage} /></div> : <>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginBottom: 14 }}>
        <div className="card" style={{ padding: '10px 12px', minWidth: 0 }}>
          <div className="muted" style={{ fontSize: 10.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em' }}>Shown</div>
          <div className="strong" style={{ fontSize: 17, marginTop: 2 }}>{filtered.length}</div>
        </div>
        <div className="card" style={{ padding: '10px 12px', minWidth: 0, borderColor: 'color-mix(in srgb, var(--green) 35%, var(--border))' }}>
          <div className="muted" style={{ fontSize: 10.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em' }}>Approved</div>
          <div className="strong" style={{ fontSize: 15, marginTop: 2, color: 'var(--green)', overflowWrap: 'anywhere' }}>{inr(totals.net)}</div>
        </div>
        <div className="card" style={{ padding: '10px 12px', minWidth: 0, borderColor: 'color-mix(in srgb, var(--amber) 35%, var(--border))' }}>
          <div className="muted" style={{ fontSize: 10.5, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.03em' }}>Pipeline</div>
          <div className="strong" style={{ fontSize: 15, marginTop: 2, color: 'var(--amber)', overflowWrap: 'anywhere' }}>{inr(totals.pend)}</div>
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table className="tbl bills-tbl responsive-tbl">
            <thead>
              <tr>
                <th className="col-extra" style={{ width: 34 }}>#</th>
                <th>Bill Number</th>
                <th className="col-extra">Project</th>
                {!isVendor && <th className="col-extra">Vendor</th>}
                <th className="col-extra">Bill Date</th>
                <th className="num">Total</th>
                <th className="col-extra" style={{ width: 210 }}>Work Status</th>
                <th className="col-extra">Debit Details</th>
                <th className="col-extra">Observation</th>
                <th className="col-extra" style={{ width: 250 }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((b, idx) => {
                const open = rowExp.isOpen(b.id);
                const paid = Number(b.paid_amount) || 0;
                const unp = Math.max(0, (Number(b.net_payable) || 0) - paid);
                const obs = Number(b.observations_count) || 0;
                const unreadMessages = Math.max(0, Number(b.messages_count || 0) - (readChats[b.id] ? Number(b.messages_count || 0) : 0));
                const canApprove = b.status === 'in_approval' && b.can_approve;
                const canReject = b.status === 'in_approval' && b.can_reject;
                const canEditDebit = (['in_approval', 'abstract_approved', 'bill_in_approval'].includes(b.status) && (user?.is_admin || hasPerm(user, 'bills', 'debit') || b.can_approve))
                  || (b.status === 'approved' && (user?.is_admin || hasPerm(user, 'payments', 'create')));
                const hasDebitDetails = b.has_debit || Number(b.open_hold_amount) > 0 || Number(b.advance_recovery) > 0;
                const debitEl = canEditDebit
                  ? <button className="btn xs icon-action" title={hasDebitDetails ? 'Edit debit details' : 'Add debit details'} aria-label={hasDebitDetails ? 'Edit debit details' : 'Add debit details'} onClick={() => router.push(`/bills/${b.id}?debit=1`)}>{hasDebitDetails ? <IcEdit /> : <IcPlus />}</button>
                  : hasDebitDetails
                    ? <button className={`debit-badge ${b.open_hold_amount > 0 && !b.has_debit ? 'hold' : ''}`} title={b.open_hold_amount > 0 && !b.has_debit ? 'View hold details' : 'View debit details'} aria-label={b.open_hold_amount > 0 && !b.has_debit ? 'View hold details' : 'View debit details'} onClick={() => router.push(`/bills/${b.id}`)}>{b.open_hold_amount > 0 && !b.has_debit ? <IcHold /> : <IcEye />}</button>
                    : <span className="muted">No debit</span>;
                const obsEl = b.can_observe
                  ? <button className="obs-btn" onClick={() => openChat(b)} title={`Open chat; ${obs} observations, ${unreadMessages} unread messages`} aria-label="Open observations and chat">
                      <IcChat size={17} />
                      <span>Observation</span>
                      <span className={`obs-badge ${unreadMessages === 0 ? 'zero' : ''}`}>{unreadMessages}</span>
                    </button>
                  : <span className="muted">—</span>;
                const actionsEl = (
                  <div className="flex" style={{ gap: 5, flexWrap: 'wrap' }}>
                    <button className="btn xs icon-action" title={isVendor && b.status === 'draft' ? 'Review and submit bill' : 'Open bill details'} aria-label={isVendor && b.status === 'draft' ? 'Review and submit bill' : 'Open bill details'} onClick={() => router.push(`/bills/${b.id}`)}><IcEye /></button>
                    {!readOnly && canApprove && <button className="btn xs green" aria-label="Approve Abstract" title="Approve abstract" disabled={actingBillId !== null} onClick={() => actOnBill(b, 'approve')}><IcCheckCircle /> Approve Abstract</button>}
                    {!readOnly && canReject && <button className="btn xs danger-solid" aria-label="Reject Abstract" title="Reject abstract" disabled={actingBillId !== null} onClick={() => { setRejectingBill(b); setRejectReason(''); }}><IcXCircle /> Reject Abstract</button>}
                    <button className="btn xs icon-action" aria-label="Download top sheet PDF" title="Print / download top sheet PDF" onClick={() => window.open(`/bills/${b.id}?print=1`, '_blank')}><IcDownload /></button>
                  </div>
                );
                return (
                  <Fragment key={b.id}>
                    <tr className={open ? 'row-expanded' : undefined}>
                      <td className="muted col-extra">{idx + 1}</td>
                      <td>
                        <div className="row-primary-cell">
                          <RowToggle open={open} onClick={() => rowExp.toggle(b.id)} label={b.abstract_number} />
                          <div className="row-primary-link">
                            <Link className="hl-link mono" href={`/bills/${b.id}`} style={{ fontSize: 12.5 }}>{b.abstract_number}</Link>
                            <div className="flex" style={{ gap: 6, flexWrap: 'wrap', alignItems: 'center', marginTop: 3 }}>
                              <span className="muted" style={{ fontSize: 11 }}>RA-{b.ra_no}</span>
                              {(() => {
                                const s = b.status || '';
                                const isAbsApproved = s === 'approved' || s === 'abstract_approved' || s === 'bill_in_approval';
                                const pill = isAbsApproved ? 'green' : s === 'in_approval' ? 'amber' : s === 'rejected' ? 'red' : 'gray';
                                const label = isAbsApproved ? 'Approved' : s === 'in_approval' ? 'In Approval' : s.replace(/_/g, ' ');
                                return <span className={`pill ${pill}`} style={{ fontSize: 10, padding: '1px 7px', textTransform: 'capitalize' }}>{label}</span>;
                              })()}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="col-extra">
                        {b.work_order?.project_id
                          ? <EntityDetailsLink entity="project" className="hl-link" href={`/projects/${b.work_order.project_id}`}><span className="strong">{b.work_order?.project}</span></EntityDetailsLink>
                          : <span className="strong">{b.work_order?.project}</span>}
                        <div className="muted" style={{ fontSize: 11 }}>
                          {b.work_order?.subproject_id
                            ? <EntityDetailsLink entity="subproject" className="hl-link" href={`/subprojects/${b.work_order.subproject_id}`} style={{ fontWeight: 500 }}>{b.work_order?.subproject}</EntityDetailsLink>
                            : b.work_order?.subproject}
                        </div>
                      </td>
                      {!isVendor && <td className="col-extra">{b.work_order?.vendor}</td>}
                      <td className="col-extra">{fmtDate(b.bill_date)}</td>
                      <td className="num">
                        <div style={{ color: unp > 0 ? 'var(--red)' : 'var(--green)', fontWeight: 700, fontSize: 12.5 }}>Unpaid: {inr(unp)}</div>
                        <div style={{ color: 'var(--green)', fontWeight: 600, fontSize: 12 }}>Paid: {inr(paid)}</div>
                      </td>
                      <td className="col-extra"><WorkStatus bill={b} /></td>
                      <td className="col-extra" style={{ textAlign: 'center' }}>{debitEl}</td>
                      <td className="col-extra" style={{ textAlign: 'center' }}>{obsEl}</td>
                      <td className="col-extra">{actionsEl}</td>
                    </tr>
                    {open && (
                      <tr className="row-detail">
                        <td colSpan={isVendor ? 9 : 10}>
                          <div className="row-detail-grid">
                            <div className="row-detail-item"><span>Project</span><b>{b.work_order?.project || '—'}{b.work_order?.subproject ? ` / ${b.work_order.subproject}` : ''}</b></div>
                            {!isVendor && <div className="row-detail-item"><span>Vendor</span><b>{b.work_order?.vendor || '—'}</b></div>}
                            <div className="row-detail-item"><span>Bill Date</span><b>{fmtDate(b.bill_date)}</b></div>
                            <div className="row-detail-item span-2"><span>Work Status</span><WorkStatus bill={b} /></div>
                            <div className="row-detail-item"><span>Debit Details</span><span>{debitEl}</span></div>
                            <div className="row-detail-item"><span>Observation</span><span>{obsEl}</span></div>
                            <div className="row-detail-item span-2"><span>Actions</span>{actionsEl}</div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {filtered.length === 0 && <tr><td colSpan={10}><div className="empty"><div className="big">🧾</div>No bills found</div></td></tr>}
            </tbody>
          </table>
        </div>
        <PaginationControls meta={abstractMeta} itemCount={filtered.length} onPageChange={setPage} />
      </div>
      {rejectingBill && (
        <Modal title={`Reject abstract ${rejectingBill.abstract_number}`} onClose={() => setRejectingBill(null)}
          footer={<><button className="btn" disabled={actingBillId !== null} onClick={() => setRejectingBill(null)}>Cancel</button>
            <button className="btn danger" disabled={actingBillId !== null || !rejectReason.trim()} onClick={() => actOnBill(rejectingBill, 'reject', rejectReason.trim())}>
              {actingBillId === rejectingBill.id ? <span className="spinner" /> : 'Reject Abstract'}
            </button></>}>
          <p className="hint" style={{ marginTop: 0 }}>Enter a reason for rejecting this abstract. The vendor will be notified. Maximum 500 characters.</p>
          <textarea className="input" rows={4} maxLength={500} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Why is this abstract being rejected?" />
        </Modal>
      )}
      {rejectingTaxBill && (
        <Modal title={`Reject Bill ${rejectingTaxBill.bill_number}`} onClose={() => setRejectingTaxBill(null)}
          footer={<><button className="btn" disabled={actingBillId !== null} onClick={() => setRejectingTaxBill(null)}>Cancel</button>
            <button className="btn danger" disabled={actingBillId !== null || !taxRejectReason.trim()} onClick={() => actOnTaxBill(rejectingTaxBill, 'reject', taxRejectReason.trim())}>
              {actingBillId === `tax-${rejectingTaxBill.id}` ? <span className="spinner" /> : 'Reject Bill'}
            </button></>}>
          <p className="hint" style={{ marginTop: 0 }}>Provide a reason. A higher-level rejection returns the Bill to Level 1; a Level 1 rejection returns it to the vendor for correction.</p>
          <textarea className="input" rows={4} maxLength={500} value={taxRejectReason} onChange={(e) => setTaxRejectReason(e.target.value)} placeholder="Why is this Bill being rejected?" />
        </Modal>
      )}
      </>}
    </>
  );

  return embedded ? content : <AppShell title="Bills & Abstract" crumbs={<><b>Home</b> • Bills</>}>{content}</AppShell>;
}
