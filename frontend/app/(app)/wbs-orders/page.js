'use client';

import { Suspense, useEffect, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import AppShell from '@/components/AppShell';
import { apiGet } from '@/lib/api';
import { moduleEnabled } from '@/modules/registry';

function WbsOrdersInner() {
  const wbs = useSearchParams().get('wbs') || '';
  const [wos, setWos] = useState([]);
  const [pos, setPos] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const qs = wbs ? `?search=${encodeURIComponent(wbs)}&per_page=100` : '?per_page=100';
    Promise.all([
      moduleEnabled('billing') ? apiGet(`/work-orders${qs}`).then((r) => (Array.isArray(r) ? r : (r?.data || []))).catch(() => []) : Promise.resolve([]),
      moduleEnabled('purchase') ? apiGet(`/purchase-orders${qs}`).then((r) => (Array.isArray(r) ? r : (r?.data || []))).catch(() => []) : Promise.resolve([]),
    ]).then(([w, p]) => {
      if (!active) return;
      setWos(w);
      setPos(p);
      setLoading(false);
    });
    return () => { active = false; };
  }, [wbs]);

  return (
    <AppShell title="WBS Orders" crumbs={<><b>Home</b> • <Link className="hl-link" href="/projects">Projects</Link> • <b>WBS: {wbs || 'All'}</b></>}>
      <div className="page-head">
        <div>
          <h1>Orders for WBS <span className="pill gray mono">{wbs || 'All'}</span></h1>
          <span className="sub">Click any Work Order or Purchase Order below to open its full details page.</span>
        </div>
        <div className="actions">
          <Link className="btn sm" href="/projects">← Back to Projects</Link>
        </div>
      </div>

      {loading ? (
        <div className="card card-pad" style={{ textAlign: 'center' }}><span className="spinner" /> Loading…</div>
      ) : (
        <div style={{ display: 'grid', gap: 14 }}>
          {moduleEnabled('billing') && (
            <div className="card">
              <div className="card-pad" style={{ borderBottom: '1px solid var(--border)' }}>
                <h3 className="card-title" style={{ margin: 0 }}>Work Orders ({wos.length})</h3>
              </div>
              <div className="table-wrap">
                <table className="tbl">
                  <thead><tr><th>Order #</th><th>Vendor</th><th>Status</th><th className="num">Amount (₹)</th></tr></thead>
                  <tbody>
                    {wos.map((w) => (
                      <tr key={w.id}>
                        <td><Link className="hl-link mono" href={`/work-orders/${w.id}`}>{w.order_number || `WO #${w.id}`}</Link></td>
                        <td>{w.vendor?.name || '—'}</td>
                        <td><span className="pill blue">{w.status || 'draft'}</span></td>
                        <td className="num">{Number(w.total_amount || 0).toLocaleString('en-IN')}</td>
                      </tr>
                    ))}
                    {wos.length === 0 && <tr><td colSpan={4}><div className="empty">No work orders found for this WBS code.</div></td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {moduleEnabled('purchase') && (
            <div className="card">
              <div className="card-pad" style={{ borderBottom: '1px solid var(--border)' }}>
                <h3 className="card-title" style={{ margin: 0 }}>Purchase Orders ({pos.length})</h3>
              </div>
              <div className="table-wrap">
                <table className="tbl">
                  <thead><tr><th>PO #</th><th>Vendor</th><th>Status</th><th className="num">Amount (₹)</th></tr></thead>
                  <tbody>
                    {pos.map((p) => (
                      <tr key={p.id}>
                        <td><Link className="hl-link mono" href={`/purchase-orders/${p.id}`}>{p.order_number || `PO #${p.id}`}</Link></td>
                        <td>{p.vendor?.name || '—'}</td>
                        <td><span className="pill green">{p.status || 'draft'}</span></td>
                        <td className="num">{Number(p.total_amount || 0).toLocaleString('en-IN')}</td>
                      </tr>
                    ))}
                    {pos.length === 0 && <tr><td colSpan={4}><div className="empty">No purchase orders found for this WBS code.</div></td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </AppShell>
  );
}

export default function WbsOrdersPage() {
  return <Suspense><WbsOrdersInner /></Suspense>;
}
