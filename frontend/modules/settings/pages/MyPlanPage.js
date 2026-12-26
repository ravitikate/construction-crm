'use client';

import { useCallback, useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { apiGet } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { inr, fmtDate } from '@/lib/format';

const STATUS_PILL = { active: 'green', trial: 'amber', suspended: 'red', paid: 'green', pending: 'amber', failed: 'red' };

function UsageBar({ label, used, max }) {
  const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  const barColor = pct >= 90 ? 'var(--red)' : pct >= 70 ? 'var(--amber)' : 'var(--green)';
  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px', background: 'var(--surface-subtle)' }}>
      <div className="flex-between" style={{ fontSize: 12, marginBottom: 6 }}>
        <span className="muted" style={{ fontWeight: 600 }}>{label}</span>
        <b>{used} / {max || '∞'}</b>
      </div>
      <div style={{ height: 7, borderRadius: 99, background: 'var(--border)', overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${pct}%`, background: barColor, borderRadius: 99, transition: 'width 0.3s ease' }} />
      </div>
    </div>
  );
}

export default function MyPlanPage() {
  const toast = useToast();
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await apiGet('/saas/my-subscription'));
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  if (loading && !data) {
    return <AppShell title="My Plan & Invoices"><div style={{ padding: 48, textAlign: 'center' }}><span className="spinner" /> Loading plan…</div></AppShell>;
  }

  const tenant = data?.tenant;
  const plan = data?.plan;
  const usage = data?.usage || {};
  const modules = data?.modules || {};
  const invoices = data?.invoices || [];
  const enabledMods = Object.entries(modules).filter(([k, v]) => v && k !== 'purchase').map(([k]) => k);

  return (
    <AppShell title="My Plan & Invoices" crumbs={<><b>Home</b> • Settings • <b>My Plan &amp; Invoices</b></>}>
      <div className="page-head">
        <div>
          <h1>My Plan &amp; Invoices</h1>
          <span className="sub">{tenant ? `${tenant.company_name} — subscription plan, usage limits, enabled modules, and billing invoices.` : 'Subscription overview'}</span>
        </div>
        <button type="button" className="btn" onClick={load}>Refresh</button>
      </div>

      {/* Plan Summary Card */}
      <div className="card card-pad mb14" style={{ borderTop: '3px solid var(--primary)' }}>
        <div className="flex-between" style={{ gap: 14, flexWrap: 'wrap', marginBottom: 14 }}>
          <div>
            <div className="flex" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <h2 style={{ margin: 0, fontSize: 20 }}>{plan?.name || 'No Plan Assigned'}</h2>
              {tenant?.status && (
                <span className={`pill ${STATUS_PILL[tenant.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>
                  {tenant.status}
                </span>
              )}
              {tenant?.billing_cycle && (
                <span className="pill blue" style={{ textTransform: 'capitalize' }}>{tenant.billing_cycle}</span>
              )}
            </div>
            <div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>
              {plan?.description || 'Contact your platform administrator to assign a subscription plan.'}
            </div>
          </div>
          {plan && (
            <div style={{ textAlign: 'right' }}>
              <div className="strong" style={{ fontSize: 22, color: 'var(--primary)' }}>
                {inr(tenant?.billing_cycle === 'yearly' ? plan.yearly_price : plan.monthly_price)}
                <span className="muted" style={{ fontSize: 12, fontWeight: 500 }}> / {tenant?.billing_cycle === 'yearly' ? 'year' : 'month'}</span>
              </div>
              <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                {tenant?.status === 'trial'
                  ? `Trial ends: ${fmtDate(tenant.trial_ends_at)}`
                  : `Renewal date: ${fmtDate(tenant?.renewal_date)}`}
              </div>
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: 10 }}>
          <UsageBar label="Team Users" used={usage.users || 0} max={usage.max_users || 0} />
          <UsageBar label="Projects" used={usage.projects || 0} max={usage.max_projects || 0} />
          <div style={{ border: '1px solid var(--border)', borderRadius: 10, padding: '10px 12px', background: 'var(--surface-subtle)' }}>
            <div className="muted" style={{ fontSize: 12, fontWeight: 600 }}>Storage Quota</div>
            <div className="strong" style={{ fontSize: 16, marginTop: 4 }}>{usage.max_storage_mb ? `${(usage.max_storage_mb / 1024).toFixed(1)} GB` : 'Unlimited'}</div>
          </div>
        </div>

        <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border)' }}>
          <div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: 8 }}>
            Enabled Modules for Your Company
          </div>
          <div className="flex" style={{ gap: 6, flexWrap: 'wrap' }}>
            {enabledMods.map((mk) => (
              <span key={mk} className="pill green" style={{ fontSize: 11, textTransform: 'capitalize' }}>✓ {mk}</span>
            ))}
          </div>
        </div>
      </div>

      {/* Invoices Table */}
      <div className="card">
        <div className="card-pad" style={{ paddingBottom: 8 }}>
          <h3 className="card-title" style={{ margin: 0 }}>Subscription Invoices</h3>
          <div className="card-sub">Your company’s payment history and receipts</div>
        </div>
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr>
                <th>Invoice No.</th>
                <th>Plan</th>
                <th>Gateway</th>
                <th>Reference</th>
                <th className="num">Amount</th>
                <th>Status</th>
                <th style={{ whiteSpace: 'nowrap' }}>Paid Date</th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr key={inv.id}>
                  <td className="mono strong">{inv.invoice_number}</td>
                  <td>{inv.plan?.name || plan?.name || '—'}</td>
                  <td style={{ textTransform: 'capitalize' }}>{String(inv.gateway || '').replace('_', ' ')}</td>
                  <td className="mono muted" style={{ fontSize: 12 }}>{inv.reference || '—'}</td>
                  <td className="num strong">{inr(inv.amount)}</td>
                  <td><span className={`pill ${STATUS_PILL[inv.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{inv.status}</span></td>
                  <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(inv.paid_at)}</td>
                </tr>
              ))}
              {!invoices.length && (
                <tr><td colSpan={7}><div className="empty">No subscription invoices yet.</div></td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </AppShell>
  );
}
