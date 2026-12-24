'use client';

import Link from 'next/link';
import { inr, fmtDate, statusLabel } from '@/lib/format';
import { IcEye } from '@/components/Icons';

const sLabel = (s) => statusLabel[s] || String(s || '—').replace(/_/g, ' ');

const STATUS_PILL = { approved: 'green', in_approval: 'amber', submitted: 'blue', draft: 'gray', rejected: 'red', validated: 'green', cancelled: 'red', paid: 'green' };

function BarChart({ series }) {
  const max = Math.max(1, ...series.flatMap((s) => [s.budget, s.committed, s.actual]));
  return (
    <div>
      <div className="bar-chart">
        {series.map((s) => (
          <div key={s.label} className="bar-col" title={`${s.label}\nBudget ${inr(s.budget)}\nCommitted ${inr(s.committed)}\nActual ${inr(s.actual)}`}>
            <div className="bar-track">
              <div className="bar budget" style={{ height: `${(s.budget / max) * 100}%` }} />
              <div className="bar committed" style={{ height: `${(s.committed / max) * 100}%` }} />
              <div className="bar actual" style={{ height: `${(s.actual / max) * 100}%` }} />
            </div>
            <div className="bar-lbl">{s.label}</div>
          </div>
        ))}
      </div>
      <div className="legend" style={{ marginTop: 8 }}>
        <span><i style={{ background: 'var(--primary)' }} />Budget</span>
        <span><i style={{ background: 'var(--amber)' }} />Committed</span>
        <span><i style={{ background: 'var(--green)' }} />Actual</span>
      </div>
    </div>
  );
}

function Donut({ parts }) {
  const total = parts.reduce((s, p) => s + p.value, 0);
  const colors = { approved: '#2f9e5f', in_approval: '#d99a2b', submitted: '#2f6fed', draft: '#9aa4b2', rejected: '#d64545', paid: '#1c7c4a' };
  let acc = 0;
  const R = 32, C = 2 * Math.PI * R;
  return (
    <div className="flex" style={{ gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
      <svg width="92" height="92" viewBox="0 0 92 92">
        <circle cx="46" cy="46" r={R} fill="none" stroke="#eef1f6" strokeWidth="14" />
        {total > 0 && parts.map((p) => {
          const len = (p.value / total) * C;
          const el = (
            <circle key={p.status} cx="46" cy="46" r={R} fill="none" stroke={colors[p.status] || '#7c8aa0'} strokeWidth="14"
              strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-acc} transform="rotate(-90 46 46)" />
          );
          acc += len;
          return el;
        })}
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
        {parts.map((p) => (
          <div key={p.status} className="flex" style={{ gap: 7, fontSize: 12.5 }}>
            <i style={{ width: 10, height: 10, borderRadius: 2, background: colors[p.status] || '#7c8aa0', display: 'inline-block' }} />
            <b style={{ textTransform: 'capitalize' }}>{sLabel(p.status)}</b>
            <span className="muted">{p.count} bill{p.count !== 1 ? 's' : ''} • {inr(p.value)}</span>
          </div>
        ))}
        {parts.length === 0 && <span className="muted" style={{ fontSize: 12.5 }}>No bills yet</span>}
      </div>
    </div>
  );
}

/**
 * Details body shared by /projects/[id] and /subprojects/[id] (item 9 / 13 / 14).
 * kind: 'project' | 'subproject'
 */
export default function DetailsView({ data, kind }) {
  const entity = kind === 'project' ? data.project : data.subproject;
  const t = data.totals || {};
  const heads = data.budget_heads || [];
  const wore = data.work_orders || [];
  const pos = data.purchase_orders || [];
  const bills = data.bills || [];
  const vendors = data.vendors || [];
  const charts = data.charts || {};

  return (
    <>
      {/* Summary strip */}
      <div className="grid-6 mb14">
        <div className="card card-pad stat"><div className="k">Budget</div><div className="v">{inr(t.budget)}</div></div>
        <div className="card card-pad stat"><div className="k">Committed WO</div><div className="v">{inr(t.committed_wo)}</div></div>
        <div className="card card-pad stat"><div className="k">Committed PO</div><div className="v">{inr(t.committed_po)}</div></div>
        <div className="card card-pad stat"><div className="k">Actual billed</div><div className="v">{inr(t.actual_billed)}</div></div>
        <div className="card card-pad stat"><div className="k">Net payable</div><div className="v blue">{inr(t.net_payable)}</div></div>
        <div className="card card-pad stat"><div className="k">Paid</div><div className="v green">{inr(t.paid)}</div></div>
      </div>

      {/* Budget details table — item 14 / image-9 */}
      <div className="card mb14">
        <div className="card-pad" style={{ paddingBottom: 8 }}>
          <h3 className="card-title">Budget Details</h3>
          <div className="card-sub">Budget heads of {kind === 'project' ? 'all towers in this project' : entity?.name} with committed (WO + PO) and actual billed amounts</div>
        </div>
        <div className="table-wrap">
          <table className="tbl budget-tbl">
            <thead>
              <tr>
                <th>Budget Head Name</th>
                <th className="num" style={{ width: 190 }}>Budget Amount</th>
                <th className="num" style={{ width: 190 }}>Committed (PO + WO)</th>
                <th className="num" style={{ width: 170 }}>Actual</th>
              </tr>
            </thead>
            <tbody>
              <tr className="total-band">
                <td>Building Total</td>
                <td className="num">{inr(t.budget)}</td>
                <td className="num">{inr((t.committed_po || 0) + (t.committed_wo || 0))}</td>
                <td className="num">{inr(t.actual_billed)}</td>
              </tr>
              {heads.map((h, i) => (
                <tr key={h.wbs_code || i}>
                  <td>
                    {h.wbs_code ? (
                      <Link className="hl-link strong" href={`/wbs-orders?wbs=${encodeURIComponent(h.wbs_code)}`}>
                        {h.budget_head || h.wbs_code}
                        <span className="mono muted" style={{ fontSize: 11, marginLeft: 8 }}>{h.wbs_code}</span>
                      </Link>
                    ) : (
                      <span className="strong">{h.budget_head || '—'}</span>
                    )}
                  </td>
                  <td className="num">{inr(h.budget_amount)}</td>
                  <td className="num">{inr((h.committed_wo || 0) + (h.committed_po || 0))}</td>
                  <td className="num">{inr(h.actual)}</td>
                </tr>
              ))}
              {heads.length === 0 && <tr><td colSpan={4}><div className="empty">No validated budget heads yet for this {kind}.</div></td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* Charts */}
      <div className="two-col mb14">
        <div className="card card-pad">
          <h3 className="card-title">Top budget heads</h3>
          <div className="card-sub">Budget vs committed vs actual for the largest heads</div>
          {(charts.top_heads || []).length ? <BarChart series={charts.top_heads} /> : <div className="empty">No budget data</div>}
        </div>
        <div className="card card-pad">
          <h3 className="card-title">Bills by status</h3>
          <div className="card-sub">Value of bills in each approval state</div>
          <Donut parts={charts.bill_status || []} />
        </div>
      </div>

      {/* Work orders + combined bills — item 13 */}
      <div className="card mb14">
        <div className="card-pad" style={{ paddingBottom: 8 }}>
          <h3 className="card-title">Work Orders</h3>
          <div className="card-sub">One work order can have many bills — the combined billed amount across all its bills is shown here</div>
        </div>
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>WO Number</th><th>Vendor</th>{kind === 'project' && <th>Tower</th>}<th>Date</th>
                <th className="num">WO Value</th><th className="num">Bills</th><th className="num">Billed (combined)</th>
                <th className="num">Net approved</th><th className="num">Paid</th><th>Status</th>
              </tr>
            </thead>
            <tbody>
              {wore.map((w) => (
                <tr key={w.id}>
                  <td><Link className="hl-link mono" style={{ fontSize: 12.5 }} href={`/work-orders/${w.id}`} title="Open work order details">{w.order_number}</Link></td>
                  <td>{w.vendor}</td>
                  {kind === 'project' && <td>{w.subproject || '—'}</td>}
                  <td>{fmtDate(w.order_date)}</td>
                  <td className="num strong">{inr(w.total_amount)}</td>
                  <td className="num">{w.bills_count}</td>
                  <td className="num strong" style={{ color: 'var(--primary)' }}>{inr(w.billed_amount)}</td>
                  <td className="num">{inr(w.net_approved)}</td>
                  <td className="num">{inr(w.paid_amount)}</td>
                  <td><span className={`pill ${STATUS_PILL[w.status] || 'gray'}`}>{sLabel(w.status)}</span></td>
                </tr>
              ))}
              {wore.length === 0 && <tr><td colSpan={kind === 'project' ? 10 : 9}><div className="empty">No work orders yet</div></td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* Purchase orders */}
      <div className="card mb14">
        <div className="card-pad" style={{ paddingBottom: 8 }}>
          <h3 className="card-title">Purchase Orders</h3>
          <div className="card-sub">Material / service purchase orders for this {kind}</div>
        </div>
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr><th>PO Number</th><th>Vendor</th>{kind === 'project' && <th>Tower</th>}<th>Date</th><th className="num">PO Value</th><th>Status</th></tr>
            </thead>
            <tbody>
              {pos.map((p) => (
                <tr key={p.id}>
                  <td><Link className="hl-link mono" style={{ fontSize: 12.5 }} href={`/purchase-orders/${p.id}`} title="Open purchase order details">{p.order_number}</Link></td>
                  <td>{p.vendor}</td>
                  {kind === 'project' && <td>{p.subproject || '—'}</td>}
                  <td>{fmtDate(p.order_date)}</td>
                  <td className="num strong">{inr(p.total_amount)}</td>
                  <td><span className={`pill ${STATUS_PILL[p.status] || 'gray'}`}>{sLabel(p.status)}</span></td>
                </tr>
              ))}
              {pos.length === 0 && <tr><td colSpan={kind === 'project' ? 6 : 5}><div className="empty">No purchase orders yet</div></td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* Bills */}
      <div className="card mb14">
        <div className="card-pad" style={{ paddingBottom: 8 }}>
          <h3 className="card-title">Bills (Abstracts / RA Bills)</h3>
          <div className="card-sub">All bills raised against the work orders of this {kind}</div>
        </div>
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr><th>Bill No</th><th>RA</th><th>Work Order</th><th>Vendor</th><th>Date</th><th className="num">Gross</th><th className="num">Net Payable</th><th>Status</th><th></th></tr>
            </thead>
            <tbody>
              {bills.map((b) => (
                <tr key={b.id}>
                  <td><Link className="hl-link mono" style={{ fontSize: 12.5 }} href={`/bills/${b.id}`}>{b.abstract_number}</Link></td>
                  <td>{b.ra_no ?? '—'}</td>
                  <td>{b.work_order ? <Link className="hl-link" href={`/work-orders/${b.work_order.id}`}>{b.work_order.order_number}</Link> : '—'}</td>
                  <td>{b.vendor}</td>
                  <td>{fmtDate(b.bill_date)}</td>
                  <td className="num">{inr(b.gross_amount)}</td>
                  <td className="num strong">{inr(b.net_payable)}</td>
                  <td><span className={`pill ${STATUS_PILL[b.status] || 'gray'}`}>{sLabel(b.status)}</span></td>
                  <td><Link className="btn xs icon-action" href={`/bills/${b.id}`} title="Open bill details" aria-label="Open bill details"><IcEye /></Link></td>
                </tr>
              ))}
              {bills.length === 0 && <tr><td colSpan={9}><div className="empty">No bills yet</div></td></tr>}
            </tbody>
          </table>
        </div>
      </div>

      {/* Vendors */}
      <div className="card">
        <div className="card-pad" style={{ paddingBottom: 8 }}>
          <h3 className="card-title">Vendors on this {kind}</h3>
          <div className="card-sub">Every contractor / supplier working on this {kind}</div>
        </div>
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Vendor</th><th className="num">Work Orders</th><th className="num">WO Value</th><th className="num">Bills</th><th className="num">Billed</th></tr></thead>
            <tbody>
              {vendors.map((v) => (
                <tr key={v.name}>
                  <td className="strong"><Link className="hl-link" href="/vendors">{v.name}</Link></td>
                  <td className="num">{v.work_orders}</td>
                  <td className="num">{inr(v.wo_value)}</td>
                  <td className="num">{v.bills}</td>
                  <td className="num">{inr(v.billed)}</td>
                </tr>
              ))}
              {vendors.length === 0 && <tr><td colSpan={5}><div className="empty">No vendors yet</div></td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </>
  );
}
