'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import FyBarChart from '@/components/FyBarChart';
import { apiGet } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { inr, fmtDate } from '@/lib/format';
import { IcRefresh } from '@/components/Icons';

const ACCENT_COLOR = {
  blue: '#3b82f6',
  green: 'var(--green)',
  amber: '#f59e0b',
  red: 'var(--red)',
  primary: 'var(--primary)',
};

const formatMetricValue = (meta, raw) => {
  if (meta?.format === 'currency') return inr(raw || 0);
  return Number(raw || 0).toLocaleString('en-IN');
};

export default function CustomDashboardPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiGet('/custom-dashboards/metrics');
      setData(res);
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const fieldMap = useMemo(() => {
    const map = new Map();
    for (const f of data?.catalog?.fields || []) map.set(f.key, f);
    return map;
  }, [data]);

  const activeDashboard = data?.dashboard || null;
  const widgets = activeDashboard?.config?.widgets || [];
  const metrics = data?.metrics || {};
  const firstName = user?.name?.split(' ')[0] || 'there';

  const renderWidget = (w) => {
    const full = w.span === 'full';
    const cls = w.span === 'full' ? 'dash-span-full' : w.span === 'third' ? 'dash-span-third' : 'dash-span-half';

    if (w.type === 'kpi') {
      const meta = fieldMap.get(w.field);
      const val = formatMetricValue(meta, metrics[w.field]);
      const accent = ACCENT_COLOR[w.accent] || 'var(--primary)';
      return (
        <Link
          key={w.id}
          href={meta?.href || '/dashboard'}
          className={`card ${cls || ''}`}
          style={{
            padding: '12px 14px',
            borderLeft: `3px solid ${accent}`,
            textDecoration: 'none',
            color: 'inherit',
            background: `linear-gradient(135deg, color-mix(in srgb, ${accent} 10%, var(--card)) 0%, var(--card) 58%)`,
          }}
        >
          <div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            {w.title || meta?.label || w.field}
          </div>
          <div className="strong" style={{ fontSize: 22, marginTop: 4, fontVariantNumeric: 'tabular-nums' }}>
            {val}
          </div>
        </Link>
      );
    }

    if (w.type === 'kpi_group') {
      const accent = ACCENT_COLOR[w.accent] || 'var(--primary)';
      const fields = w.fields || [];
      return (
        <div
          key={w.id}
          className={`card ${cls || ''}`}
          style={{
            padding: '11px 13px',
            borderTop: `2.5px solid ${accent}`,
            background: `linear-gradient(180deg, color-mix(in srgb, ${accent} 7%, var(--card)) 0%, var(--card) 48px)`,
          }}
        >
          <div className="flex-between" style={{ marginBottom: 8 }}>
            <h3 className="card-title" style={{ margin: 0, fontSize: 13.5, letterSpacing: '0.01em' }}>{w.title}</h3>
            <span
              className="pill"
              style={{
                fontSize: 10,
                padding: '1px 7px',
                background: `color-mix(in srgb, ${accent} 14%, transparent)`,
                color: accent,
                border: `1px solid color-mix(in srgb, ${accent} 28%, transparent)`,
              }}
            >
              {fields.length} metrics
            </span>
          </div>
          <div className="dash-kpi-grid">
            {fields.map((fk) => {
              const meta = fieldMap.get(fk);
              const val = formatMetricValue(meta, metrics[fk]);
              const isDanger = ['delay_bills', 'over_tat', 'delay_approved', 'delay_paid', 'total_due_abstract', 'rejected_bills'].includes(fk) && Number(metrics[fk] || 0) > 0;
              const isGood = ['paid_amount', 'in_tat', 'timely_approved', 'timely_paid', 'active_projects', 'approved_bills'].includes(fk);
              const color = isDanger ? 'var(--red)' : isGood ? 'var(--green)' : undefined;
              return (
                <Link
                  key={fk}
                  href={meta?.href || '/dashboard'}
                  style={{
                    textDecoration: 'none',
                    color: 'inherit',
                    border: '1px solid var(--border)',
                    borderRadius: 8,
                    padding: '7px 9px',
                    background: 'var(--surface-subtle)',
                    display: 'block',
                    minWidth: 0,
                  }}
                >
                  <div className="muted" style={{ fontSize: 9.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.03em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {meta?.label || fk}
                  </div>
                  <div className="strong" style={{ fontSize: 15, marginTop: 2, color, fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {val}
                  </div>
                </Link>
              );
            })}
          </div>
        </div>
      );
    }

    if (w.type === 'bar_chart') {
      const chart = data?.charts?.[w.chart_key];
      return (
        <div key={w.id} className={`card ${cls || ''}`} style={{ padding: '11px 14px' }}>
          <div className="flex-between" style={{ marginBottom: 4, gap: 8, flexWrap: 'wrap' }}>
            <h3 className="card-title" style={{ margin: 0, fontSize: 13.5 }}>{w.title || chart?.title}</h3>
            <span className="pill gray" style={{ fontSize: 10, padding: '1px 7px' }}>{data?.fy?.label}</span>
          </div>
          <FyBarChart chart={chart} />
        </div>
      );
    }

    if (w.type === 'table') {
      const allRows = data?.tables?.[w.table_key] || [];
      const rowLimit = Math.max(1, Number(w.limit || 5));
      const rows = allRows.slice(0, rowLimit);
      return (
        <div key={w.id} className={`card ${cls || ''}`} style={{ overflow: 'hidden' }}>
          <div className="flex-between" style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
            <h3 className="card-title" style={{ margin: 0, fontSize: 13.5 }}>{w.title}</h3>
            <span className="pill gray" style={{ fontSize: 10, padding: '1px 7px' }}>
              {allRows.length > rows.length ? `${rows.length} / ${allRows.length} rows` : `${allRows.length} rows`}
            </span>
          </div>
          <div className="table-wrap">
            {w.table_key === 'due_bills' && (
              <table className="tbl responsive-tbl">
                <thead>
                  <tr>
                    <th>Bill / Vendor</th>
                    <th className="col-extra" style={{ whiteSpace: 'nowrap' }}>Due Date</th>
                    <th className="num">Balance</th>
                    <th style={{ whiteSpace: 'nowrap' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={`${r.id}-${r.bill_number}`}>
                      <td>
                        <Link className="hl-link mono" style={{ fontSize: 11.5, overflowWrap: 'anywhere' }} href={`/bills/${r.id}?tab=bill`}>{r.bill_number}</Link>
                        <div className="muted" style={{ fontSize: 11 }}>{r.project} • {r.vendor} ({r.payment_duration_days}d)</div>
                      </td>
                      <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{fmtDate(r.due_date)}</td>
                      <td className="num strong">{inr(r.balance)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {r.days_diff < 0
                          ? <span className="pill red" style={{ fontSize: 10 }}>{Math.abs(r.days_diff)}d overdue</span>
                          : <span className="pill amber" style={{ fontSize: 10 }}>{r.days_diff}d left</span>}
                      </td>
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan={4}><div className="empty" style={{ padding: 14 }}>No due or delayed bills 🎉</div></td></tr>}
                </tbody>
              </table>
            )}

            {w.table_key === 'pending_abstracts' && (
              <table className="tbl responsive-tbl">
                <thead>
                  <tr>
                    <th>Abstract</th>
                    <th className="col-extra">Vendor</th>
                    <th className="num">Amount</th>
                    <th style={{ whiteSpace: 'nowrap' }}>Due</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link className="hl-link mono" style={{ fontSize: 12 }} href={`/bills/${r.id}`}>RA-{r.ra_no}</Link>
                        <div className="muted" style={{ fontSize: 11 }}>{r.project}</div>
                      </td>
                      <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{r.vendor}</td>
                      <td className="num strong">{inr(r.amount)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        {r.is_overdue
                          ? <span className="pill red" style={{ fontSize: 10 }}>Overdue</span>
                          : fmtDate(r.due_at)}
                      </td>
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan={4}><div className="empty" style={{ padding: 14 }}>No pending abstracts 🎉</div></td></tr>}
                </tbody>
              </table>
            )}

            {w.table_key === 'recent_payments' && (
              <table className="tbl responsive-tbl">
                <thead>
                  <tr>
                    <th>Bill / Vendor</th>
                    <th className="col-extra" style={{ whiteSpace: 'nowrap' }}>Date</th>
                    <th className="num">Amount</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link className="hl-link mono" style={{ fontSize: 11.5, overflowWrap: 'anywhere' }} href={`/bills/${r.bill_id}?tab=bill`}>{r.bill_number}</Link>
                        <div className="muted" style={{ fontSize: 11 }}>{r.vendor}</div>
                      </td>
                      <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{fmtDate(r.payment_date)}</td>
                      <td className="num strong" style={{ color: 'var(--green)' }}>{inr(r.amount)}</td>
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan={3}><div className="empty" style={{ padding: 14 }}>No payments recorded yet.</div></td></tr>}
                </tbody>
              </table>
            )}

            {w.table_key === 'vendor_summary' && (
              <table className="tbl responsive-tbl">
                <thead>
                  <tr>
                    <th>Vendor</th>
                    <th className="num">WO Value</th>
                    <th className="num col-extra">Paid</th>
                    <th className="num">Balance</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link className="hl-link strong" href="/vendors">{r.name}</Link>
                        <div className="muted" style={{ fontSize: 11 }}>{r.wo_count} WOs • {r.bills_count} Bills</div>
                      </td>
                      <td className="num">{inr(r.wo_value)}</td>
                      <td className="num strong col-extra" style={{ color: r.paid > 0 ? 'var(--green)' : undefined }}>{inr(r.paid)}</td>
                      <td className="num" style={{ color: r.balance > 0.01 ? 'var(--amber)' : undefined }}>{inr(r.balance)}</td>
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan={4}><div className="empty" style={{ padding: 14 }}>No vendors found.</div></td></tr>}
                </tbody>
              </table>
            )}

            {w.table_key === 'project_summary' && (
              <table className="tbl responsive-tbl">
                <thead>
                  <tr>
                    <th>Project</th>
                    <th className="num col-extra">Budget</th>
                    <th className="num">Paid</th>
                    <th style={{ whiteSpace: 'nowrap' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link className="hl-link strong" href={`/projects/${r.id}`}>{r.name}</Link>
                        <div className="muted" style={{ fontSize: 11 }}>{r.towers} Towers • WO {inr(r.wo_value)}</div>
                      </td>
                      <td className="num col-extra">{inr(r.budget)}</td>
                      <td className="num strong" style={{ color: r.paid > 0 ? 'var(--green)' : undefined }}>{inr(r.paid)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <span className={`pill ${r.is_active ? 'green' : 'gray'}`} style={{ fontSize: 10 }}>
                          {r.is_active ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan={4}><div className="empty" style={{ padding: 14 }}>No projects found.</div></td></tr>}
                </tbody>
              </table>
            )}

            {w.table_key === 'work_orders_status' && (
              <table className="tbl responsive-tbl">
                <thead>
                  <tr>
                    <th>WO / Vendor</th>
                    <th className="num">WO Value</th>
                    <th className="num col-extra">Paid</th>
                    <th style={{ whiteSpace: 'nowrap' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <Link className="hl-link mono" style={{ fontSize: 11.5, overflowWrap: 'anywhere' }} href={`/work-orders/${r.id}`}>{r.order_number}</Link>
                        <div className="muted" style={{ fontSize: 11 }}>{r.vendor} • {r.payment_duration}{r.expected_date ? ` • Due ${fmtDate(r.expected_date)}` : ''}</div>
                      </td>
                      <td className="num">{inr(r.total_amount)}</td>
                      <td className="num strong col-extra" style={{ color: r.paid > 0 ? 'var(--green)' : undefined }}>{inr(r.paid)}</td>
                      <td style={{ whiteSpace: 'nowrap' }}><span className="pill gray" style={{ fontSize: 10, textTransform: 'capitalize' }}>{r.status}</span></td>
                    </tr>
                  ))}
                  {!rows.length && <tr><td colSpan={4}><div className="empty" style={{ padding: 14 }}>No work orders found.</div></td></tr>}
                </tbody>
              </table>
            )}
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <AppShell title="Dashboard" crumbs={<><b>Home</b> • <b>Dashboard</b></>}>
      <div className="page-head" style={{ marginBottom: 10 }}>
        <div>
          <div className="flex" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <h1 style={{ fontSize: 19, margin: 0 }}>Hello, {firstName}</h1>
            <span className="pill amber" style={{ fontSize: 10.5 }}>{activeDashboard?.name || 'Executive Dashboard'}</span>
            {data?.fy?.label && <span className="pill blue" style={{ fontSize: 10.5 }}>{data.fy.label}</span>}
          </div>
          <span className="sub" style={{ fontSize: 12 }}>Live project, billing, payment, and TAT overview</span>
        </div>
        <div className="actions" style={{ gap: 6, flexWrap: 'wrap' }}>
          <button type="button" className="btn sm icon-action" title="Refresh" aria-label="Refresh" onClick={() => load()}>
            <IcRefresh />
          </button>
        </div>
      </div>

      {loading && !data ? (
        <div style={{ padding: 48, textAlign: 'center' }}><span className="spinner" /> Loading dashboard…</div>
      ) : (
        <div className="dash-grid">
          {widgets.map(renderWidget)}
        </div>
      )}
    </AppShell>
  );
}
