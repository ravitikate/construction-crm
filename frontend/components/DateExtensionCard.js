'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import Modal from '@/components/Modal';
import { apiGet, apiPost } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { fmtDate } from '@/lib/format';
import { useExpandableRows, RowToggle } from '@/components/DataTableControls';

const todayStr = () => {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

const dateOnly = (val) => (val ? String(val).slice(0, 10) : '');

export function isOrderExpectedExpired(expectedDate) {
  const d = dateOnly(expectedDate);
  if (!d) return false;
  return d < todayStr();
}

const PILL = {
  pending: 'amber',
  approved: 'green',
  rejected: 'red',
};

/**
 * Displays overdue expected-date warning, "Request Date Extension" modal,
 * and extension request history (with Approve / Reject for reviewers).
 */
export default function DateExtensionCard({
  orderType,
  orderId,
  orderNumber,
  expectedDate,
  status,
  canReview = false,
  onExtended,
}) {
  const { user } = useAuth();
  const toast = useToast();
  const canRequest = !!(user?.is_admin || user?.user_type === 'vendor' || hasPerm(user, 'date_extensions', 'create'));
  const allowReview = !!(canReview || user?.is_admin || hasPerm(user, 'date_extensions', 'approve'));
  const [requests, setRequests] = useState([]);
  const [reqModal, setReqModal] = useState(null);
  const [reviewModal, setReviewModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const exp = useExpandableRows();

  const expired = isOrderExpectedExpired(expectedDate) && status !== 'closed' && status !== 'cancelled';
  const hasPending = requests.some((r) => r.status === 'pending');

  const load = useCallback(async () => {
    if (!orderId) return;
    try {
      const rows = await apiGet(`/date-extensions?order_type=${orderType}&order_id=${orderId}`);
      setRequests(Array.isArray(rows) ? rows : []);
    } catch {
      setRequests([]);
    }
  }, [orderType, orderId]);

  useEffect(() => { load(); }, [load]);

  const submitRequest = async () => {
    if (!reqModal?.requested_expected_date) { toast('Please select a new expected date', 'err'); return; }
    if (!reqModal?.reason?.trim()) { toast('Please enter a reason for the extension', 'err'); return; }
    setBusy(true);
    try {
      await apiPost('/date-extensions', {
        order_type: orderType,
        order_id: orderId,
        requested_expected_date: reqModal.requested_expected_date,
        reason: reqModal.reason.trim(),
      });
      toast('Date extension request submitted');
      setReqModal(null);
      await load();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setBusy(false);
    }
  };

  const act = async (action) => {
    setBusy(true);
    try {
      await apiPost(`/date-extensions/${reviewModal.id}/act`, {
        action,
        review_note: reviewModal.review_note?.trim() || null,
      });
      toast(action === 'approve' ? 'Extension approved — expected date updated' : 'Extension request rejected');
      setReviewModal(null);
      await load();
      if (action === 'approve' && onExtended) await onExtended();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setBusy(false);
    }
  };

  if (!expired && requests.length === 0) return null;

  return (
    <>
      {expired && (
        <div
          className="card card-pad mb14 no-print"
          role="alert"
          style={{
            borderColor: 'color-mix(in srgb, var(--red) 45%, var(--border))',
            background: 'color-mix(in srgb, var(--red) 8%, var(--card))',
          }}
        >
          <div className="flex-between" style={{ gap: 12, flexWrap: 'wrap' }}>
            <div>
              <div className="strong" style={{ color: 'var(--red)', fontSize: 13.5 }}>
                Expected date expired ({fmtDate(expectedDate)})
              </div>
              <div className="muted" style={{ fontSize: 12.5, marginTop: 2 }}>
                {orderType === 'work_order'
                  ? 'New abstracts cannot be created until the expected date is extended and approved.'
                  : 'This purchase order has passed its expected date. Request an extension to update it.'}
              </div>
            </div>
            {!hasPending ? (
              canRequest && (
                <button
                  type="button"
                  className="btn sm primary"
                  onClick={() => setReqModal({ requested_expected_date: '', reason: '' })}
                >
                  Request Date Extension
                </button>
              )
            ) : (
              <span className="pill amber">Extension request pending</span>
            )}
          </div>
        </div>
      )}

      {requests.length > 0 && (
        <div className="card mb14 no-print">
          <div className="card-pad" style={{ paddingBottom: 8 }}>
            <h3 className="card-title">Date Extension Requests</h3>
            <div className="card-sub">History of expected date extension requests for {orderNumber}</div>
          </div>
          <div className="table-wrap">
            <table className="tbl responsive-tbl">
              <thead>
                <tr>
                  <th className="col-extra">Current Date</th>
                  <th>Requested Date</th>
                  <th className="col-extra">Reason</th>
                  <th className="col-extra">Requested By</th>
                  <th className="num">Status</th>
                  <th className="col-extra" style={{ width: 140 }}></th>
                </tr>
              </thead>
              <tbody>
                {requests.map((r) => {
                  const open = exp.isOpen(r.id);
                  const statusBadge = <span className={`pill ${PILL[r.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{r.status}</span>;
                  const actionsEl = allowReview && r.status === 'pending' ? (
                    <div className="flex" style={{ gap: 6 }}>
                      <button type="button" className="btn xs green" onClick={() => setReviewModal({ ...r, action: 'approve', review_note: '' })}>Approve</button>
                      <button type="button" className="btn xs danger" onClick={() => setReviewModal({ ...r, action: 'reject', review_note: '' })}>Reject</button>
                    </div>
                  ) : r.status !== 'pending' && r.reviewed_by?.name ? (
                    <span className="muted" style={{ fontSize: 11.5 }}>By {r.reviewed_by.name}</span>
                  ) : null;
                  return (
                    <Fragment key={r.id}>
                      <tr className={open ? 'row-expanded' : undefined}>
                        <td className="col-extra">{fmtDate(r.current_expected_date)}</td>
                        <td className="strong">
                          <div className="row-primary-cell">
                            <RowToggle open={open} onClick={() => exp.toggle(r.id)} label={fmtDate(r.requested_expected_date)} />
                            <span>{fmtDate(r.requested_expected_date)}</span>
                          </div>
                        </td>
                        <td className="col-extra" style={{ maxWidth: 280 }}>
                          <div>{r.reason}</div>
                          {r.review_note && <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>Note: {r.review_note}</div>}
                        </td>
                        <td className="col-extra">{r.requested_by?.name || '—'}</td>
                        <td className="num">{statusBadge}</td>
                        <td className="col-extra">{actionsEl}</td>
                      </tr>
                      {open && (
                        <tr className="row-detail">
                          <td colSpan={6}>
                            <div className="row-detail-grid">
                              <div className="row-detail-item"><span>Current Date</span><b>{fmtDate(r.current_expected_date)}</b></div>
                              <div className="row-detail-item"><span>Requested By</span><b>{r.requested_by?.name || '—'}</b></div>
                              <div className="row-detail-item span-2"><span>Reason</span><b>{r.reason}</b></div>
                              {r.review_note && <div className="row-detail-item span-2"><span>Review Note</span><b>{r.review_note}</b></div>}
                              {actionsEl && <div className="row-detail-item span-2"><span>Actions</span>{actionsEl}</div>}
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

      {reqModal && (
        <Modal
          title={`Request Date Extension — ${orderNumber}`}
          onClose={() => !busy && setReqModal(null)}
          footer={(
            <>
              <button type="button" className="btn" disabled={busy} onClick={() => setReqModal(null)}>Cancel</button>
              <button type="button" className="btn primary" disabled={busy} onClick={submitRequest}>
                {busy ? <span className="spinner" /> : 'Submit Request'}
              </button>
            </>
          )}
        >
          <div className="form-grid">
            <div className="field">
              <label>Current Expected Date</label>
              <input className="input" value={fmtDate(expectedDate)} readOnly disabled />
            </div>
            <div className="field">
              <label>Requested New Expected Date *</label>
              <input
                type="date"
                className="input"
                min={todayStr()}
                value={reqModal.requested_expected_date}
                onChange={(e) => setReqModal({ ...reqModal, requested_expected_date: e.target.value })}
              />
            </div>
            <div className="field span-full">
              <label>Reason *</label>
              <textarea
                className="input"
                rows={3}
                maxLength={1000}
                placeholder="Explain why the expected date needs to be extended…"
                value={reqModal.reason}
                onChange={(e) => setReqModal({ ...reqModal, reason: e.target.value })}
              />
            </div>
          </div>
        </Modal>
      )}

      {reviewModal && (
        <Modal
          title={`${reviewModal.action === 'approve' ? 'Approve' : 'Reject'} Date Extension — ${orderNumber}`}
          onClose={() => !busy && setReviewModal(null)}
          footer={(
            <>
              <button type="button" className="btn" disabled={busy} onClick={() => setReviewModal(null)}>Cancel</button>
              <button
                type="button"
                className={`btn ${reviewModal.action === 'approve' ? 'primary' : 'danger'}`}
                disabled={busy}
                onClick={() => act(reviewModal.action)}
              >
                {busy ? <span className="spinner" /> : reviewModal.action === 'approve' ? 'Approve & Extend Date' : 'Reject Request'}
              </button>
            </>
          )}
        >
          <p className="muted" style={{ marginTop: 0 }}>
            {reviewModal.action === 'approve'
              ? `Approving will update the expected date from ${fmtDate(reviewModal.current_expected_date)} to ${fmtDate(reviewModal.requested_expected_date)}.`
              : `Rejecting the request to extend the expected date to ${fmtDate(reviewModal.requested_expected_date)}.`}
          </p>
          <div className="field">
            <label>Review Note (optional)</label>
            <textarea
              className="input"
              rows={3}
              maxLength={500}
              placeholder="Add an optional note…"
              value={reviewModal.review_note}
              onChange={(e) => setReviewModal({ ...reviewModal, review_note: e.target.value })}
            />
          </div>
        </Modal>
      )}
    </>
  );
}
