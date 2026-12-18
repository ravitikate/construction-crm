'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { apiGet } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { inr, inrShort, fmtDate, statusLabel } from '@/lib/format';
import { IcEye } from '@/components/Icons';

const STATUS_PILL = { draft: 'gray', in_approval: 'amber', approved: 'green', rejected: 'red' };

export default function DashboardPage() {
  const { user } = useAuth();
  const [data, setData] = useState(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    apiGet('/dashboard').then(setData).catch((e) => setErr(e.message));
  }, []);

  if (err) return <AppShell title="Dashboard"><div className="card card-pad">{err}</div></AppShell>;
  if (!data) return <AppShell title="Dashboard"><div style={{ padding: 40, textAlign: 'center' }}><span className="spinner" /> Loading…</div></AppShell>;

  const s = data.stats;
  const isVendor = user?.user_type === 'vendor';

  return (
    <AppShell title="Dashboard" crumbs={<><b>Home</b> • Dashboard</>}>
      <div className="page-head">
        <h1>Hello, {user?.name?.split(' ')[0]} 👋</h1>
        <span className="sub">{isVendor ? 'Here is your billing status' : 'Live overview of your projects'}</span>
      </div>

      <div className="stat-grid">
        <div className="stat blue"><div className="lbl">Work Orders</div><div className="val">{s.work_orders}</div><div className="sub">Value {inrShort(s.work_order_value)}</div></div>
        <div className="stat"><div className="lbl">Bills Raised</div><div className="val">{s.bills_total}</div><div className="sub">{s.bills_in_approval} in approval</div></div>
        <div className="stat green"><div className="lbl">Approved Bills</div><div className="val">{s.bills_approved}</div><div className="sub">Net {inrShort(s.net_payable)}</div></div>
        <div className="stat amber"><div className="lbl">Pending Approvals</div><div className="val">{isVendor ? s.bills_in_approval : (s.pending_approvals ?? 0)}</div><div className="sub">{isVendor ? 'awaiting decision' : 'waiting for your action'}</div></div>
        {!isVendor && <div className="stat"><div className="lbl">Paid</div><div className="val">{inrShort(s.paid_amount)}</div><div className="sub">across approved bills</div></div>}
        {!isVendor && <div className="stat red"><div className="lbl">Rejected</div><div className="val">{s.bills_rejected}</div><div className="sub">needs rework</div></div>}
      </div>

      {!isVendor && (
        <div className="card card-pad mb14">
          <div className="flex-between mb14">
            <div>
              <h3 className="card-title">Pending your approval</h3>
              <div className="card-sub" style={{ margin: 0 }}>Abstract bills currently waiting at your level</div>
            </div>
            <Link className="btn sm icon-action" href="/approvals-inbox" title="Open approval inbox" aria-label="Open approval inbox"><IcEye /></Link>
          </div>
          {data.pending_approvals.length === 0 ? (
            <div className="empty" style={{ padding: 24 }}>Nothing pending for you 🎉</div>
          ) : (
            <div className="table-wrap">
              <table className="tbl">
                <thead><tr><th>Bill</th><th>Project / Tower</th><th>Vendor</th><th className="num">Net Payable</th><th>Level</th><th>Due</th><th></th></tr></thead>
                <tbody>
                  {data.pending_approvals.map((p) => (
                    <tr key={p.abstract_id + '-' + p.level}>
                      <td className="strong">RA-{p.ra_no}</td>
                      <td>{p.project} <span className="muted">/ {p.subproject}</span></td>
                      <td>{p.vendor}</td>
                      <td className="num">{inr(p.net_payable)}</td>
                      <td><span className="pill amber">Level {p.level}</span></td>
                      <td>{fmtDate(p.due_at)}</td>
                      <td><Link className="btn sm primary icon-action" href={`/bills/${p.abstract_id}`} title="Review bill" aria-label="Review bill"><IcEye /></Link></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="card card-pad">
        <h3 className="card-title">Recent bills</h3>
        <div className="card-sub">Latest abstract bills across all work orders</div>
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Bill</th><th>Project / Tower</th>{!isVendor && <th>Vendor</th>}<th>Date</th><th className="num">Net Payable</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {data.recent_bills.map((b) => (
                <tr key={b.id}>
                  <td className="strong">RA-{b.ra_no} <span className="muted mono">{b.abstract_number.split('/').pop()}</span></td>
                  <td>{b.project} <span className="muted">/ {b.subproject}</span></td>
                  {!isVendor && <td>{b.vendor}</td>}
                  <td>{fmtDate(b.bill_date)}</td>
                  <td className="num">{inr(b.net_payable)}</td>
                  <td><span className={`pill ${STATUS_PILL[b.status]}`}>{statusLabel[b.status]}</span></td>
                  <td><Link className="btn sm icon-action" href={`/bills/${b.id}`} title="Open bill details" aria-label="Open bill details"><IcEye /></Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
