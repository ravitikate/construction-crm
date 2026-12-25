'use client';

import { Fragment, useEffect, useState, useCallback } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import EntityDetailsLink from '@/components/EntityDetailsLink';
import Modal from '@/components/Modal';
import { useExpandableRows, RowToggle } from '@/components/DataTableControls';
import { apiGet, apiPost } from '@/lib/api';
import { hasPerm, useAuth } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { inr, fmtDate } from '@/lib/format';
import { IcDownload } from '@/components/Icons';
import DateExtensionCard from '@/components/DateExtensionCard';

const CAT_TYPES = { material: 'Material', labour: 'Labour', material_labour: 'Material + Labour', service: 'Service' };

export default function PurchaseOrderDetailPage() {
  const { id } = useParams();
  const router = useRouter();
  const search = useSearchParams();
  const { user } = useAuth();
  const toast = useToast();
  const itemExp = useExpandableRows();
  const [po, setPo] = useState(null);
  const [closeModal, setCloseModal] = useState(false);
  const [closeQuantities, setCloseQuantities] = useState({});
  const [closing, setClosing] = useState(false);
  const printMode = search?.get('print') === '1';

  const load = useCallback(async () => {
    try { setPo(await apiGet(`/purchase-orders/${id}`)); } catch (e) { toast(errMsg(e), 'err'); }
  }, [id, toast]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (po && printMode) {
      const t = setTimeout(() => window.print(), 400);
      return () => clearTimeout(t);
    }
  }, [po, printMode]);

  if (!po) return <AppShell title="Purchase Order"><div style={{ padding: 40, textAlign: 'center' }}><span className="spinner" /> Loading…</div></AppShell>;

  const basic = (po.items || []).reduce((s, it) => s + (Number(it.amount) || 0), 0);
  const gst = (po.items || []).reduce((s, it) => s + ((Number(it.amount) || 0) * (Number(it.gst_percent) || 0)) / 100, 0);
  const retention = (po.items || []).reduce((s, it) => s + ((Number(it.amount) || 0) * (Number(it.retention_percent) || 0)) / 100, 0);
  const closedUsedAmount = (po.items || []).reduce((sum, item) => sum + Math.round((Number(item.used_quantity) || 0) * (Number(item.rate) || 0) * 100) / 100, 0);
  const closedReleasedAmount = (po.items || []).reduce((sum, item) => sum + Math.max(0, Number(item.amount) - Math.round((Number(item.used_quantity) || 0) * (Number(item.rate) || 0) * 100) / 100), 0);
  const closeReleasedPreview = (po.items || []).reduce((sum, item) => {
    const used = Number(closeQuantities[item.id] || 0);
    const usedAmount = Math.round(used * (Number(item.rate) || 0) * 100) / 100;
    return sum + Math.max(0, Number(item.amount) - usedAmount);
  }, 0);
  const invalidCloseQuantities = (po.items || []).some((item) => {
    const value = closeQuantities[item.id];
    return value === undefined || value === '' || !Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > Number(item.quantity);
  });

  const openCloseModal = () => {
    setCloseQuantities(Object.fromEntries((po.items || []).map((item) => [item.id, ''])));
    setCloseModal(true);
  };

  const closePurchaseOrder = async () => {
    setClosing(true);
    try {
      const result = await apiPost(`/purchase-orders/${po.id}/close`, {
        items: po.items.map((item) => ({
          purchase_order_item_id: item.id,
          used_quantity: Number(closeQuantities[item.id]),
        })),
      });
      toast(`Purchase order closed; ${inr(result.released_amount)} returned to the WBS budget.`);
      setCloseModal(false);
      await load();
    } catch (e) { toast(errMsg(e), 'err'); }
    finally { setClosing(false); }
  };

  const body = (
    <div className="print-area">
      <div className="page-head no-print">
        <div>
          <h1 style={{ fontSize: 17 }} className="mono">Purchase Order {po.order_number}</h1>
          <span className="sub">
            <EntityDetailsLink entity="project" className="hl-link" href={`/projects/${po.project?.id}`}>{po.project?.name}</EntityDetailsLink> / <EntityDetailsLink entity="subproject" className="hl-link" href={`/subprojects/${po.subproject?.id}`}>{po.subproject?.name}</EntityDetailsLink> • {po.vendor?.name}
          </span>
        </div>
        <div className="actions">
          <span className={`pill ${po.status === 'validated' ? 'green' : po.status === 'closed' ? 'gray' : po.status === 'cancelled' ? 'red' : 'amber'}`}>
            {po.status === 'validated' ? (user?.user_type === 'vendor' ? 'Approved' : 'Validated') : po.status === 'closed' ? 'Closed' : po.status === 'cancelled' ? 'Cancelled' : 'Draft'}
          </span>
          {hasPerm(user, 'purchase_orders', 'close') && po.status === 'validated' && (
            <button className="btn danger" onClick={openCloseModal}>Close Purchase Order</button>
          )}
          <button className="btn" onClick={() => window.print()}><IcDownload /> Print / Download PDF</button>
          <button className="btn" onClick={() => router.push('/purchase-orders')}>← Back</button>
        </div>
      </div>

      {printMode && (
        <div style={{ marginBottom: 14 }}>
          <h2 style={{ margin: '0 0 2px', fontSize: 20 }}>PURCHASE ORDER</h2>
          <div className="muted" style={{ fontSize: 13 }}>{po.order_number}</div>
        </div>
      )}

      <div className="card card-pad mb14">
        <div className="detail-kv-grid">
          <div><div className="hint">PO Number</div><b className="mono" style={{ fontSize: 12.5 }}>{po.order_number}</b></div>
          <div><div className="hint">Project</div><b><EntityDetailsLink entity="project" className="hl-link" href={`/projects/${po.project?.id}`}>{po.project?.name}</EntityDetailsLink></b></div>
          <div><div className="hint">Tower / Subproject</div><b><EntityDetailsLink entity="subproject" className="hl-link" href={`/subprojects/${po.subproject?.id}`}>{po.subproject?.name}</EntityDetailsLink></b></div>
          <div><div className="hint">Vendor</div><b>{po.vendor?.name}</b></div>
          <div><div className="hint">Vendor GSTIN</div><b>{po.vendor?.gstin || '—'}</b></div>
          <div><div className="hint">Vendor PAN</div><b>{po.vendor?.pan || '—'}</b></div>
          <div><div className="hint">Category</div><b style={{ textTransform: 'capitalize' }}>{po.category} — {CAT_TYPES[po.category_type] || po.category_type}</b></div>
          <div><div className="hint">Billing Company</div><b>{po.billing_company?.name || '—'}</b></div>
          <div><div className="hint">Order Date</div><b>{fmtDate(po.order_date)}</b></div>
          <div><div className="hint">Expected Date</div><b>{fmtDate(po.expected_date)}</b></div>
          <div><div className="hint">Billing Cycle</div><b>{po.billing_cycle || '—'}</b></div>
          <div><div className="hint">Payment Cycle</div><b>{po.payment_duration || '—'}</b></div>
          <div><div className="hint">Reference No.</div><b>{po.reference_number || '—'}</b></div>
          <div><div className="hint">Status</div><b style={{ textTransform: 'capitalize' }}>{po.status}</b></div>
          {po.notes && <div className="span-2"><div className="hint">Notes</div><b>{po.notes}</b></div>}
        </div>
      </div>

      <DateExtensionCard
        orderType="purchase_order"
        orderId={po.id}
        orderNumber={po.order_number}
        expectedDate={po.expected_date}
        status={po.status}
        canReview={user?.user_type !== 'vendor' && (user?.is_admin || hasPerm(user, 'purchase_orders', 'validate') || hasPerm(user, 'purchase_orders', 'edit'))}
        onExtended={load}
      />

      <div className="card">
        <div className="card-pad" style={{ paddingBottom: 6 }}>
          <h3 className="card-title">Items / BOQ</h3>
        </div>
        <div className="table-wrap">
          <table className="tbl responsive-tbl">
            <thead>
              <tr>
                <th className="col-extra">#</th>
                <th className="col-extra">WBS</th>
                <th>Description</th>
                <th className="col-extra">Unit</th>
                <th className="num col-extra">Qty</th>
                <th className="num col-extra">Rate</th>
                <th className="num col-extra">GST %</th>
                <th className="num col-extra">Ret %</th>
                <th className="num">Amount</th>
              </tr>
            </thead>
            <tbody>
              {(po.items || []).map((it) => {
                const open = itemExp.isOpen(it.id);
                return (
                  <Fragment key={it.id}>
                    <tr className={open ? 'row-expanded' : undefined}>
                      <td className="muted col-extra">{it.sr_no}</td>
                      <td className="mono col-extra" style={{ fontSize: 12 }}>{it.wbs_code || '—'}</td>
                      <td>
                        <div className="row-primary-cell">
                          <RowToggle open={open} onClick={() => itemExp.toggle(it.id)} label={it.description || 'PO item'} />
                          <span className="row-primary-link">{it.description}</span>
                        </div>
                      </td>
                      <td className="col-extra">{it.unit || '—'}</td>
                      <td className="num col-extra">{Number(it.quantity).toLocaleString()}</td>
                      <td className="num col-extra">{inr(it.rate, false)}</td>
                      <td className="num col-extra">{Number(it.gst_percent)}%</td>
                      <td className="num col-extra">{Number(it.retention_percent)}%</td>
                      <td className="num strong">{inr(it.amount, false)}</td>
                    </tr>
                    {open && (
                      <tr className="row-detail">
                        <td colSpan={9}>
                          <div className="row-detail-grid">
                            <div className="row-detail-item"><span>WBS</span><b className="mono">{it.wbs_code || '—'}</b></div>
                            <div className="row-detail-item"><span>Unit</span><b>{it.unit || '—'}</b></div>
                            <div className="row-detail-item"><span>Qty</span><b>{Number(it.quantity).toLocaleString()}</b></div>
                            <div className="row-detail-item"><span>Rate</span><b>{inr(it.rate, false)}</b></div>
                            <div className="row-detail-item"><span>GST %</span><b>{Number(it.gst_percent)}%</b></div>
                            <div className="row-detail-item"><span>Ret %</span><b>{Number(it.retention_percent)}%</b></div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
            <tfoot>
              <tr style={{ background: 'var(--surface-subtle)' }}>
                <td className="col-extra" colSpan={7} />
                <td className="strong">Basic / GST / Retention</td>
                <td className="num strong">{inr(basic, false)} / {inr(gst, false)} / −{inr(retention, false)}</td>
              </tr>
              <tr style={{ background: 'var(--surface-muted)' }}>
                <td className="col-extra" colSpan={7} />
                <td className="strong">PO Total (incl. GST)</td>
                <td className="num strong" style={{ fontSize: 15 }}>{inr(basic + gst)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        {po.status === 'closed' && (
          <div className="card-pad" style={{ borderTop: '1px solid var(--border)' }}>
            <div className="flex-between" style={{ flexWrap: 'wrap', gap: 8 }}>
              <span><b>Final used amount:</b> {inr(closedUsedAmount)}</span>
              <span><b>Returned to WBS budget:</b> {inr(closedReleasedAmount)}</span>
              {po.closed_by && <span className="muted">Closed by {po.closed_by.name}{po.closed_at ? ` on ${fmtDate(po.closed_at)}` : ''}</span>}
            </div>
            <div className="table-wrap mt8">
              <table className="tbl">
                <thead><tr><th>WBS</th><th>Description</th><th className="num">Ordered Qty</th><th className="num">Final Used Qty</th><th className="num">Returned to WBS</th></tr></thead>
                <tbody>
                  {(po.items || []).map((item) => (
                    <tr key={item.id}>
                      <td className="mono">{item.wbs_code || '—'}</td>
                      <td>{item.description}</td>
                      <td className="num">{Number(item.quantity).toLocaleString()} {item.unit || ''}</td>
                      <td className="num">{Number(item.used_quantity || 0).toLocaleString()} {item.unit || ''}</td>
                      <td className="num">{inr(Math.max(0, Number(item.amount) - Math.round((Number(item.used_quantity) || 0) * Number(item.rate) * 100) / 100), false)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {printMode && (
        <div style={{ marginTop: 40, display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
          <div>Prepared by: ______________</div>
          <div>Checked by: ______________</div>
          <div>Authorised Signatory: ______________</div>
        </div>
      )}
    </div>
  );

  const closeDialog = closeModal && (
    <Modal
      title={`Close Purchase Order — ${po.order_number}`}
      onClose={() => !closing && setCloseModal(false)}
      size="lg"
      footer={(
        <>
          <button className="btn" onClick={() => setCloseModal(false)} disabled={closing}>Cancel</button>
          <button className="btn danger" onClick={closePurchaseOrder} disabled={closing || invalidCloseQuantities}>
            {closing ? <span className="spinner" /> : 'Close and Release Balance'}
          </button>
        </>
      )}
    >
      <p className="muted">Enter the final used quantity for every line. The unused basic amount for each WBS line will return to its budget allocation.</p>
      <div className="table-wrap">
        <table className="tbl">
          <thead><tr><th>WBS</th><th>Description</th><th className="num">Ordered Qty</th><th style={{ width: 150 }}>Final Used Qty</th><th className="num">Unused Amount</th></tr></thead>
          <tbody>
            {(po.items || []).map((item) => {
              const used = Number(closeQuantities[item.id] || 0);
              const usedAmount = Math.round(used * Number(item.rate) * 100) / 100;
              const unusedAmount = Math.max(0, Number(item.amount) - usedAmount);
              return (
                <tr key={item.id}>
                  <td className="mono">{item.wbs_code || '—'}</td>
                  <td>{item.description}</td>
                  <td className="num">{Number(item.quantity).toLocaleString()} {item.unit || ''}</td>
                  <td>
                    <input
                      className="input sm"
                      type="number"
                      min="0"
                      max={item.quantity}
                      step="0.001"
                      value={closeQuantities[item.id] ?? ''}
                      onChange={(event) => setCloseQuantities((current) => ({ ...current, [item.id]: event.target.value }))}
                      aria-label={`Final used quantity for ${item.description}`}
                    />
                  </td>
                  <td className="num">{inr(unusedAmount, false)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className="flex-between mt8" style={{ flexWrap: 'wrap', gap: 8 }}>
        <span className="muted">Estimated unused basic amount to return to WBS</span>
        <b>{inr(closeReleasedPreview)}</b>
      </div>
    </Modal>
  );

  if (printMode) return (<div style={{ padding: 24, background: '#fff', minHeight: '100vh' }}>{body}</div>);
  return <AppShell title="Purchase Order" crumbs={<><b>Home</b> • Purchase • <b>{po.order_number}</b></>}>{body}{closeDialog}</AppShell>;
}
