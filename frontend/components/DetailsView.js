'use client';

import { Fragment, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { inr, fmtDate, statusLabel } from '@/lib/format';
import { IcEye } from '@/components/Icons';
import { usePagedTable, useExpandableRows, TableToolbar, TablePager } from '@/components/DataTableControls';

function RowToggle({ open, onClick, label }) {
  return (
    <button
      type="button"
      className={`row-toggle-btn${open ? ' open' : ''}`}
      onClick={onClick}
      aria-expanded={open}
      aria-label={open ? `Collapse ${label}` : `Expand ${label}`}
      title={open ? 'Hide details' : 'Show details'}
    >
      {open ? '−' : '+'}
    </button>
  );
}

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

  const headSearch = useCallback((h) => `${h.budget_head || ''} ${h.wbs_code || ''}`, []);
  const woSearch = useCallback((w) => `${w.order_number || ''} ${w.vendor || ''} ${w.subproject || ''} ${sLabel(w.status)}`, []);
  const poSearch = useCallback((p) => `${p.order_number || ''} ${p.vendor || ''} ${p.subproject || ''} ${sLabel(p.status)}`, []);
  const billSearch = useCallback((b) => `${b.abstract_number || ''} ${b.ra_no ?? ''} ${b.work_order?.order_number || ''} ${b.vendor || ''} ${sLabel(b.status)}`, []);
  const vendorSearch = useCallback((v) => `${v.name || ''}`, []);

  const woStatuses = useMemo(() => [...new Set(wore.map((w) => w.status).filter(Boolean))], [wore]);
  const poStatuses = useMemo(() => [...new Set(pos.map((p) => p.status).filter(Boolean))], [pos]);
  const billStatuses = useMemo(() => [...new Set(bills.map((b) => b.status).filter(Boolean))], [bills]);

  const headsTbl = usePagedTable(heads, headSearch, { defaultPageSize: 10 });
  const woTbl = usePagedTable(wore, woSearch, { defaultPageSize: 10 });
  const poTbl = usePagedTable(pos, poSearch, { defaultPageSize: 10 });
  const billsTbl = usePagedTable(bills, billSearch, { defaultPageSize: 10 });
  const vendorsTbl = usePagedTable(vendors, vendorSearch, { defaultPageSize: 10 });

  const headExp = useExpandableRows();
  const woExp = useExpandableRows();
  const poExp = useExpandableRows();
  const billExp = useExpandableRows();
  const vendorExp = useExpandableRows();

  const woCols = kind === 'project' ? 10 : 9;
  const poCols = kind === 'project' ? 6 : 5;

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
        <TableToolbar table={headsTbl} placeholder="Search budget head or WBS…" />
        <div className="table-wrap">
          <table className="tbl budget-tbl responsive-tbl">
            <thead>
              <tr>
                <th>Budget Head Name</th>
                <th className="num" style={{ width: 190 }}>Budget Amount</th>
                <th className="num col-extra" style={{ width: 190 }}>Committed (PO + WO)</th>
                <th className="num col-extra" style={{ width: 170 }}>Actual</th>
              </tr>
            </thead>
            <tbody>
              <tr className="total-band">
                <td>
                  <div className="row-primary-cell">
                    <RowToggle open={headExp.isOpen('__total__')} onClick={() => headExp.toggle('__total__')} label="Building Total" />
                    <span>Building Total</span>
                  </div>
                </td>
                <td className="num">{inr(t.budget)}</td>
                <td className="num col-extra">{inr((t.committed_po || 0) + (t.committed_wo || 0))}</td>
                <td className="num col-extra">{inr(t.actual_billed)}</td>
              </tr>
              {headExp.isOpen('__total__') && (
                <tr className="row-detail total-band-detail">
                  <td colSpan={4}>
                    <div className="row-detail-grid">
                      <div className="row-detail-item"><span>Committed (PO + WO)</span><b>{inr((t.committed_po || 0) + (t.committed_wo || 0))}</b></div>
                      <div className="row-detail-item"><span>Actual</span><b>{inr(t.actual_billed)}</b></div>
                    </div>
                  </td>
                </tr>
              )}
              {headsTbl.rows.map((h, i) => {
                const rowKey = h.wbs_code || h.budget_head || String(i);
                const open = headExp.isOpen(rowKey);
                return (
                  <Fragment key={rowKey}>
                    <tr className={open ? 'row-expanded' : undefined}>
                      <td>
                        <div className="row-primary-cell">
                          <RowToggle open={open} onClick={() => headExp.toggle(rowKey)} label={h.budget_head || h.wbs_code || 'row'} />
                          {h.wbs_code ? (
                            <Link className="hl-link strong" href={`/wbs-orders?wbs=${encodeURIComponent(h.wbs_code)}`}>
                              {h.budget_head || h.wbs_code}
                              <span className="mono muted" style={{ fontSize: 11, marginLeft: 8 }}>{h.wbs_code}</span>
                            </Link>
                          ) : (
                            <span className="strong">{h.budget_head || '—'}</span>
                          )}
                        </div>
                      </td>
                      <td className="num">{inr(h.budget_amount)}</td>
                      <td className="num col-extra">{inr((h.committed_wo || 0) + (h.committed_po || 0))}</td>
                      <td className="num col-extra">{inr(h.actual)}</td>
                    </tr>
                    {open && (
                      <tr className="row-detail">
                        <td colSpan={4}>
                          <div className="row-detail-grid">
                            <div className="row-detail-item"><span>Committed (PO + WO)</span><b>{inr((h.committed_wo || 0) + (h.committed_po || 0))}</b></div>
                            <div className="row-detail-item"><span>Actual</span><b>{inr(h.actual)}</b></div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {headsTbl.filteredCount === 0 && (
                <tr>
                  <td colSpan={4}>
                    <div className="empty">
                      {headsTbl.isFiltered ? 'No matching budget heads.' : `No validated budget heads yet for this ${kind}.`}
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <TablePager table={headsTbl} />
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
        <TableToolbar table={woTbl} placeholder="Search WO number, vendor, tower…" statuses={woStatuses} statusLabel={sLabel} />
        <div className="table-wrap">
          <table className="tbl responsive-tbl">
            <thead>
              <tr>
                <th>WO Number</th>
                <th className="col-extra">Vendor</th>
                {kind === 'project' && <th className="col-extra" style={{ whiteSpace: 'nowrap' }}>Tower</th>}
                <th className="col-extra" style={{ whiteSpace: 'nowrap' }}>Date</th>
                <th className="num" style={{ whiteSpace: 'nowrap' }}>WO Value</th>
                <th className="num col-extra" style={{ whiteSpace: 'nowrap' }}>Bills</th>
                <th className="num col-extra" style={{ whiteSpace: 'nowrap' }}>Billed</th>
                <th className="num col-extra" style={{ whiteSpace: 'nowrap' }}>Net Approved</th>
                <th className="num col-extra" style={{ whiteSpace: 'nowrap' }}>Paid</th>
                <th className="col-extra" style={{ whiteSpace: 'nowrap' }}>Status</th>
              </tr>
            </thead>
            <tbody>
              {woTbl.rows.map((w) => {
                const open = woExp.isOpen(w.id);
                return (
                  <Fragment key={w.id}>
                    <tr className={open ? 'row-expanded' : undefined}>
                      <td style={{ minWidth: 165 }}>
                        <div className="row-primary-cell">
                          <RowToggle open={open} onClick={() => woExp.toggle(w.id)} label={w.order_number} />
                          <Link className="hl-link mono row-primary-link" style={{ fontSize: 12, overflowWrap: 'anywhere' }} href={`/work-orders/${w.id}`} title="Open work order details">{w.order_number}</Link>
                        </div>
                      </td>
                      <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{w.vendor}</td>
                      {kind === 'project' && <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{w.subproject || '—'}</td>}
                      <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{fmtDate(w.order_date)}</td>
                      <td className="num strong" style={{ whiteSpace: 'nowrap' }}>{inr(w.total_amount)}</td>
                      <td className="num col-extra" style={{ whiteSpace: 'nowrap' }}>{w.bills_count}</td>
                      <td className="num strong col-extra" style={{ color: 'var(--primary)', whiteSpace: 'nowrap' }}>{inr(w.billed_amount)}</td>
                      <td className="num col-extra" style={{ whiteSpace: 'nowrap' }}>{inr(w.net_approved)}</td>
                      <td className="num col-extra" style={{ whiteSpace: 'nowrap', color: Number(w.paid_amount) > 0 ? 'var(--green)' : undefined, fontWeight: Number(w.paid_amount) > 0 ? 700 : undefined }}>{inr(w.paid_amount)}</td>
                      <td className="col-extra" style={{ whiteSpace: 'nowrap' }}><span className={`pill ${STATUS_PILL[w.status] || 'gray'}`}>{sLabel(w.status)}</span></td>
                    </tr>
                    {open && (
                      <tr className="row-detail">
                        <td colSpan={woCols}>
                          <div className="row-detail-grid">
                            <div className="row-detail-item"><span>Vendor</span><b>{w.vendor}</b></div>
                            {kind === 'project' && <div className="row-detail-item"><span>Tower</span><b>{w.subproject || '—'}</b></div>}
                            <div className="row-detail-item"><span>Date</span><b>{fmtDate(w.order_date)}</b></div>
                            <div className="row-detail-item"><span>Bills</span><b>{w.bills_count}</b></div>
                            <div className="row-detail-item"><span>Billed (combined)</span><b style={{ color: 'var(--primary)' }}>{inr(w.billed_amount)}</b></div>
                            <div className="row-detail-item"><span>Net approved</span><b>{inr(w.net_approved)}</b></div>
                            <div className="row-detail-item"><span>Paid</span><b>{inr(w.paid_amount)}</b></div>
                            <div className="row-detail-item"><span>Status</span><span><span className={`pill ${STATUS_PILL[w.status] || 'gray'}`}>{sLabel(w.status)}</span></span></div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {woTbl.filteredCount === 0 && (
                <tr>
                  <td colSpan={woCols}>
                    <div className="empty">{woTbl.isFiltered ? 'No matching work orders.' : 'No work orders yet'}</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <TablePager table={woTbl} />
      </div>

      {/* Purchase orders */}
      <div className="card mb14">
        <div className="card-pad" style={{ paddingBottom: 8 }}>
          <h3 className="card-title">Purchase Orders</h3>
          <div className="card-sub">Material / service purchase orders for this {kind}</div>
        </div>
        <TableToolbar table={poTbl} placeholder="Search PO number, vendor, tower…" statuses={poStatuses} statusLabel={sLabel} />
        <div className="table-wrap">
          <table className="tbl responsive-tbl">
            <thead>
              <tr>
                <th>PO Number</th>
                <th className="col-extra">Vendor</th>
                {kind === 'project' && <th className="col-extra">Tower</th>}
                <th className="col-extra">Date</th>
                <th className="num">PO Value</th>
                <th className="col-extra">Status</th>
              </tr>
            </thead>
            <tbody>
              {poTbl.rows.map((p) => {
                const open = poExp.isOpen(p.id);
                return (
                  <Fragment key={p.id}>
                    <tr className={open ? 'row-expanded' : undefined}>
                      <td>
                        <div className="row-primary-cell">
                          <RowToggle open={open} onClick={() => poExp.toggle(p.id)} label={p.order_number} />
                          <Link className="hl-link mono row-primary-link" style={{ fontSize: 12.5 }} href={`/purchase-orders/${p.id}`} title="Open purchase order details">{p.order_number}</Link>
                        </div>
                      </td>
                      <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{p.vendor}</td>
                      {kind === 'project' && <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{p.subproject || '—'}</td>}
                      <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{fmtDate(p.order_date)}</td>
                      <td className="num strong" style={{ whiteSpace: 'nowrap' }}>{inr(p.total_amount)}</td>
                      <td className="col-extra" style={{ whiteSpace: 'nowrap' }}><span className={`pill ${STATUS_PILL[p.status] || 'gray'}`}>{sLabel(p.status)}</span></td>
                    </tr>
                    {open && (
                      <tr className="row-detail">
                        <td colSpan={poCols}>
                          <div className="row-detail-grid">
                            <div className="row-detail-item"><span>Vendor</span><b>{p.vendor}</b></div>
                            {kind === 'project' && <div className="row-detail-item"><span>Tower</span><b>{p.subproject || '—'}</b></div>}
                            <div className="row-detail-item"><span>Date</span><b>{fmtDate(p.order_date)}</b></div>
                            <div className="row-detail-item"><span>Status</span><span><span className={`pill ${STATUS_PILL[p.status] || 'gray'}`}>{sLabel(p.status)}</span></span></div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {poTbl.filteredCount === 0 && (
                <tr>
                  <td colSpan={poCols}>
                    <div className="empty">{poTbl.isFiltered ? 'No matching purchase orders.' : 'No purchase orders yet'}</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <TablePager table={poTbl} />
      </div>

      {/* Bills */}
      <div className="card mb14">
        <div className="card-pad" style={{ paddingBottom: 8 }}>
          <h3 className="card-title">Bills (Abstracts / RA Bills)</h3>
          <div className="card-sub">All bills raised against the work orders of this {kind}</div>
        </div>
        <TableToolbar table={billsTbl} placeholder="Search bill no, WO, vendor…" statuses={billStatuses} statusLabel={sLabel} />
        <div className="table-wrap">
          <table className="tbl responsive-tbl">
            <thead>
              <tr>
                <th>Bill No</th>
                <th className="col-extra">RA</th>
                <th className="col-extra">Work Order</th>
                <th className="col-extra">Vendor</th>
                <th className="col-extra">Date</th>
                <th className="num col-extra">Gross</th>
                <th className="num">Net Payable</th>
                <th className="col-extra">Status</th>
                <th className="col-extra"></th>
              </tr>
            </thead>
            <tbody>
              {billsTbl.rows.map((b) => {
                const open = billExp.isOpen(b.id);
                return (
                  <Fragment key={b.id}>
                    <tr className={open ? 'row-expanded' : undefined}>
                      <td>
                        <div className="row-primary-cell">
                          <RowToggle open={open} onClick={() => billExp.toggle(b.id)} label={b.abstract_number} />
                          <Link className="hl-link mono row-primary-link" style={{ fontSize: 12.5 }} href={`/bills/${b.id}`}>{b.abstract_number}</Link>
                        </div>
                      </td>
                      <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{b.ra_no ?? '—'}</td>
                      <td className="col-extra" style={{ minWidth: 150 }}><div style={{ overflowWrap: 'anywhere' }}>{b.work_order ? <Link className="hl-link mono" style={{ fontSize: 12 }} href={`/work-orders/${b.work_order.id}`}>{b.work_order.order_number}</Link> : '—'}</div></td>
                      <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{b.vendor}</td>
                      <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{fmtDate(b.bill_date)}</td>
                      <td className="num col-extra">{inr(b.gross_amount)}</td>
                      <td className="num strong">{inr(b.net_payable)}</td>
                      <td className="col-extra" style={{ whiteSpace: 'nowrap' }}><span className={`pill ${STATUS_PILL[b.status] || 'gray'}`}>{sLabel(b.status)}</span></td>
                      <td className="col-extra" style={{ whiteSpace: 'nowrap' }}><Link className="btn xs icon-action" href={`/bills/${b.id}`} title="Open bill details" aria-label="Open bill details"><IcEye /></Link></td>
                    </tr>
                    {open && (
                      <tr className="row-detail">
                        <td colSpan={9}>
                          <div className="row-detail-grid">
                            <div className="row-detail-item"><span>RA</span><b>{b.ra_no ?? '—'}</b></div>
                            <div className="row-detail-item"><span>Date</span><b>{fmtDate(b.bill_date)}</b></div>
                            <div className="row-detail-item span-2"><span>Work Order</span><span>{b.work_order ? <Link className="hl-link" href={`/work-orders/${b.work_order.id}`}>{b.work_order.order_number}</Link> : '—'}</span></div>
                            <div className="row-detail-item"><span>Vendor</span><b>{b.vendor}</b></div>
                            <div className="row-detail-item"><span>Gross</span><b>{inr(b.gross_amount)}</b></div>
                            <div className="row-detail-item"><span>Status</span><span><span className={`pill ${STATUS_PILL[b.status] || 'gray'}`}>{sLabel(b.status)}</span></span></div>
                            <div className="row-detail-item"><span>Action</span><Link className="btn xs" href={`/bills/${b.id}`}>Open bill</Link></div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {billsTbl.filteredCount === 0 && (
                <tr>
                  <td colSpan={9}>
                    <div className="empty">{billsTbl.isFiltered ? 'No matching bills.' : 'No bills yet'}</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <TablePager table={billsTbl} />
      </div>

      {/* Vendors */}
      <div className="card">
        <div className="card-pad" style={{ paddingBottom: 8 }}>
          <h3 className="card-title">Vendors on this {kind}</h3>
          <div className="card-sub">Every contractor / supplier working on this {kind}</div>
        </div>
        <TableToolbar table={vendorsTbl} placeholder="Search vendor name…" />
        <div className="table-wrap">
          <table className="tbl responsive-tbl">
            <thead>
              <tr>
                <th>Vendor</th>
                <th className="num col-extra">Work Orders</th>
                <th className="num">WO Value</th>
                <th className="num col-extra">Bills</th>
                <th className="num col-extra">Billed</th>
              </tr>
            </thead>
            <tbody>
              {vendorsTbl.rows.map((v) => {
                const open = vendorExp.isOpen(v.name);
                return (
                  <Fragment key={v.name}>
                    <tr className={open ? 'row-expanded' : undefined}>
                      <td className="strong" style={{ whiteSpace: 'nowrap' }}>
                        <div className="row-primary-cell">
                          <RowToggle open={open} onClick={() => vendorExp.toggle(v.name)} label={v.name} />
                          <Link className="hl-link" href="/vendors">{v.name}</Link>
                        </div>
                      </td>
                      <td className="num col-extra">{v.work_orders}</td>
                      <td className="num">{inr(v.wo_value)}</td>
                      <td className="num col-extra">{v.bills}</td>
                      <td className="num col-extra">{inr(v.billed)}</td>
                    </tr>
                    {open && (
                      <tr className="row-detail">
                        <td colSpan={5}>
                          <div className="row-detail-grid">
                            <div className="row-detail-item"><span>Work Orders</span><b>{v.work_orders}</b></div>
                            <div className="row-detail-item"><span>Bills</span><b>{v.bills}</b></div>
                            <div className="row-detail-item"><span>Billed</span><b>{inr(v.billed)}</b></div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {vendorsTbl.filteredCount === 0 && (
                <tr>
                  <td colSpan={5}>
                    <div className="empty">{vendorsTbl.isFiltered ? 'No matching vendors.' : 'No vendors yet'}</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <TablePager table={vendorsTbl} />
      </div>
    </>
  );
}
