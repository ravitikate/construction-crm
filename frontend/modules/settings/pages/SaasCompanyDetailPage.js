'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { apiGet } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { inr, fmtDate } from '@/lib/format';
import {
  IcActivity,
  IcBill,
  IcBudget,
  IcBuilding,
  IcCalendar,
  IcChart,
  IcFolder,
  IcGavel,
  IcMenu,
  IcOrder,
  IcTree,
  IcUsers,
  IcX,
} from '@/components/Icons';

const STATUS_PILL = { active: 'green', trial: 'amber', suspended: 'red', paid: 'green', pending: 'amber', failed: 'red', approved: 'green', validated: 'green', draft: 'gray', closed: 'gray' };

export default function SaasCompanyDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [tab, setTab] = useState('overview');
  const [subnavOpen, setSubnavOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await apiGet(`/saas/tenants/${id}/data`));
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setLoading(false);
    }
  }, [id, toast]);

  useEffect(() => { load(); }, [load]);

  const openTab = (k) => { setTab(k); setSubnavOpen(false); };

  if (loading && !data) {
    return <AppShell title="Company Details"><div style={{ padding: 48, textAlign: 'center' }}><span className="spinner" /> Loading company overview…</div></AppShell>;
  }

  const t = data?.tenant;
  const s = data?.summary || {};

  const navGroups = [
    {
      label: 'Overview',
      items: [
        { key: 'overview', label: 'Company Overview', icon: IcChart },
        { key: 'projects', label: 'Projects & Towers', icon: IcFolder, count: s.projects || 0 },
        { key: 'budgets', label: 'Budgets', icon: IcBudget, count: s.budgets || 0 },
      ],
    },
    {
      label: 'Operations',
      items: [
        { key: 'orders', label: 'WO & PO', icon: IcOrder, count: (s.work_orders || 0) + (s.purchase_orders || 0) },
        { key: 'bills', label: 'Bills & Abstracts', icon: IcBill, count: s.bills || 0 },
        { key: 'payments', label: 'Payments & TAT', icon: IcActivity, count: data?.payments?.length || 0 },
        { key: 'wbs', label: 'Heads & WBS', icon: IcTree, count: s.wbs_count || 0 },
      ],
    },
    {
      label: 'Directory & Add-ons',
      items: [
        { key: 'parties', label: 'Clients & Vendors', icon: IcBuilding, count: (s.clients || 0) + (s.vendors || 0) },
        { key: 'users', label: 'Team / Users', icon: IcUsers, count: s.users || 0 },
        { key: 'bidding', label: 'Bidding', icon: IcGavel, count: s.bids_count || 0 },
        { key: 'planning', label: 'Planning', icon: IcCalendar, count: s.plan_tasks_count || 0 },
        { key: 'invoices', label: 'SaaS Invoices', icon: IcBill, count: s.invoices || 0 },
      ],
    },
  ];

  const currentLabel = navGroups.flatMap((g) => g.items).find((i) => i.key === tab)?.label || 'Overview';

  return (
    <AppShell
      title={t?.company_name || 'Company'}
      crumbs={<><b>Home</b> • <Link className="hl-link" href="/saas">SaaS Control</Link> • <b>{t?.company_name || id}</b></>}
    >
      <div className="page-head">
        <div>
          <div className="flex" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <h1 style={{ margin: 0 }}>{t?.company_name || 'Company Overview'}</h1>
            {t?.status && <span className={`pill ${STATUS_PILL[t.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{t.status}</span>}
            {t?.plan?.name && <span className="pill blue">{t.plan.name}</span>}
          </div>
          <span className="sub">
            {t?.owner_name || '—'}{t?.owner_email ? ` • ${t.owner_email}` : ''}{t?.custom_domain ? ` • ${t.custom_domain}` : ''}
          </span>
        </div>
        <div className="actions" style={{ gap: 8 }}>
          <Link className="btn sm" href="/saas">← Back to SaaS Control</Link>
          <button type="button" className="btn sm" onClick={load}>Refresh</button>
        </div>
      </div>

      <button type="button" className="project-subnav-toggle" onClick={() => setSubnavOpen(true)} aria-expanded={subnavOpen}>
        <span className="toggle-left"><IcMenu /> Sections</span>
        <span className="toggle-current">{currentLabel}</span>
      </button>

      <div className="project-workspace">
        {subnavOpen && <button type="button" className="project-subnav-backdrop" aria-label="Close" onClick={() => setSubnavOpen(false)} />}

        <aside className={`card project-subnav ${subnavOpen ? 'open' : ''}`} aria-label="Company Sections">
          <div className="project-subnav-mobile-head">
            <strong>{t?.company_name}</strong>
            <button type="button" className="close-btn" onClick={() => setSubnavOpen(false)} aria-label="Close"><IcX /></button>
          </div>
          <div className="project-subnav-active-tower">
            <div className="t-name">{t?.company_name}</div>
            <div className="t-meta">{t?.plan?.name || 'No plan'} · {t?.billing_cycle}</div>
          </div>
          {navGroups.map((g) => (
            <div key={g.label} className="project-subnav-group">
              <div className="nav-section" style={{ padding: '4px 10px 6px' }}><span>{g.label}</span></div>
              {g.items.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    type="button"
                    className={`project-subnav-item ${tab === item.key ? 'on' : ''}`}
                    onClick={() => openTab(item.key)}
                  >
                    <Icon size={15} />
                    <span className="subnav-label">{item.label}</span>
                    {typeof item.count === 'number' && <span className="subnav-count">{item.count}</span>}
                  </button>
                );
              })}
            </div>
          ))}
        </aside>

        <div className="project-workspace-content">
          {tab === 'overview' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="dash-kpi-grid">
                <div className="card card-pad" style={{ borderTop: '2.5px solid #3b82f6' }}><div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase' }}>Projects / Towers</div><div className="strong" style={{ fontSize: 22, marginTop: 4 }}>{s.projects || 0} <span className="muted" style={{ fontSize: 13 }}>/ {s.towers || 0} towers</span></div></div>
                <div className="card card-pad" style={{ borderTop: '2.5px solid var(--primary)' }}><div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase' }}>Total Budget</div><div className="strong" style={{ fontSize: 20, marginTop: 4 }}>{inr(s.budget_value || 0)}</div><div className="muted" style={{ fontSize: 11.5 }}>{s.budgets || 0} budgets</div></div>
                <div className="card card-pad" style={{ borderTop: '2.5px solid #f59e0b' }}><div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase' }}>WO / PO Value</div><div className="strong" style={{ fontSize: 20, marginTop: 4 }}>{inr((s.work_order_value || 0) + (s.purchase_order_value || 0))}</div><div className="muted" style={{ fontSize: 11.5 }}>{s.work_orders || 0} WO · {s.purchase_orders || 0} PO</div></div>
                <div className="card card-pad" style={{ borderTop: '2.5px solid var(--green)' }}><div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase' }}>Paid Amount</div><div className="strong" style={{ fontSize: 20, marginTop: 4, color: 'var(--green)' }}>{inr(s.total_paid || 0)}</div><div className="muted" style={{ fontSize: 11.5 }}>{s.bills || 0} bills</div></div>
                <div className="card card-pad" style={{ borderTop: '2.5px solid var(--amber)' }}><div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase' }}>Unpaid Balance</div><div className="strong" style={{ fontSize: 20, marginTop: 4, color: 'var(--amber)' }}>{inr(s.unpaid_amount || 0)}</div></div>
                <div className="card card-pad" style={{ borderTop: '2.5px solid var(--red)' }}><div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase' }}>TAT (In / Over)</div><div className="strong" style={{ fontSize: 22, marginTop: 4 }}><span style={{ color: 'var(--green)' }}>{s.in_tat || 0}</span> <span className="muted">/</span> <span style={{ color: (s.over_tat || 0) > 0 ? 'var(--red)' : undefined }}>{s.over_tat || 0}</span></div></div>
                <div className="card card-pad"><div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase' }}>Team / Parties</div><div className="strong" style={{ fontSize: 18, marginTop: 4 }}>{s.users || 0} users</div><div className="muted" style={{ fontSize: 11.5 }}>{s.clients || 0} clients · {s.vendors || 0} vendors</div></div>
                <div className="card card-pad"><div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase' }}>Bidding / Planning</div><div className="strong" style={{ fontSize: 18, marginTop: 4 }}>{s.bids_count || 0} bids · {s.plan_tasks_count || 0} tasks</div></div>
                <div className="card card-pad"><div className="muted" style={{ fontSize: 10.5, fontWeight: 700, textTransform: 'uppercase' }}>SaaS Revenue</div><div className="strong" style={{ fontSize: 20, marginTop: 4, color: 'var(--green)' }}>{inr(s.invoice_revenue || 0)}</div><div className="muted" style={{ fontSize: 11.5 }}>{s.invoices || 0} invoices</div></div>
              </div>
            </div>
          )}

          {tab === 'projects' && (
            <div className="card table-wrap">
              <table className="tbl">
                <thead><tr><th>Project</th><th>Code</th><th>Client</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {(data?.projects || []).map((p) => (
                    <tr key={p.id}>
                      <td className="strong">{p.name}</td>
                      <td className="mono muted">{p.short_code || '—'}</td>
                      <td>{p.client?.name || '—'}</td>
                      <td><span className={`pill ${p.is_active ? 'green' : 'gray'}`}>{p.is_active ? 'Active' : 'Inactive'}</span></td>
                      <td><Link className="btn xs primary" href={`/projects/${p.id}`}>Open →</Link></td>
                    </tr>
                  ))}
                  {!data?.projects?.length && <tr><td colSpan={5}><div className="empty">No projects yet.</div></td></tr>}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'budgets' && (
            <div className="card table-wrap">
              <table className="tbl">
                <thead><tr><th>Budget</th><th>Project / Tower</th><th className="num">Amount</th><th>Status</th></tr></thead>
                <tbody>
                  {(data?.budgets || []).map((b) => (
                    <tr key={b.id}>
                      <td className="strong">{b.title || `Budget #${b.id}`}</td>
                      <td>{b.project?.name || '—'}{b.subproject?.name ? ` / ${b.subproject.name}` : ''}</td>
                      <td className="num strong">{inr(b.total_amount)}</td>
                      <td><span className={`pill ${STATUS_PILL[b.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{b.status}</span></td>
                    </tr>
                  ))}
                  {!data?.budgets?.length && <tr><td colSpan={4}><div className="empty">No budgets yet.</div></td></tr>}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'orders' && (
            <div className="card table-wrap">
              <table className="tbl">
                <thead><tr><th>Type</th><th>Order No.</th><th>Vendor</th><th className="num">Amount</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {(data?.work_orders || []).map((w) => (
                    <tr key={`wo-${w.id}`}>
                      <td><span className="pill blue">WO</span></td>
                      <td className="mono strong">{w.order_number}</td>
                      <td>{w.vendor?.name || '—'}</td>
                      <td className="num strong">{inr(w.total_amount)}</td>
                      <td><span className={`pill ${STATUS_PILL[w.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{w.status}</span></td>
                      <td><Link className="btn xs primary" href={`/work-orders/${w.id}`}>Open →</Link></td>
                    </tr>
                  ))}
                  {(data?.purchase_orders || []).map((p) => (
                    <tr key={`po-${p.id}`}>
                      <td><span className="pill green">PO</span></td>
                      <td className="mono strong">{p.order_number}</td>
                      <td>{p.vendor?.name || '—'}</td>
                      <td className="num strong">{inr(p.total_amount)}</td>
                      <td><span className={`pill ${STATUS_PILL[p.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{p.status}</span></td>
                      <td><Link className="btn xs primary" href={`/purchase-orders/${p.id}`}>Open →</Link></td>
                    </tr>
                  ))}
                  {!data?.work_orders?.length && !data?.purchase_orders?.length && <tr><td colSpan={6}><div className="empty">No work orders or purchase orders yet.</div></td></tr>}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'bills' && (
            <div className="card table-wrap">
              <table className="tbl">
                <thead><tr><th>Bill / Abstract</th><th>Vendor</th><th className="num">Net Payable</th><th className="num">Paid</th><th>Status</th><th></th></tr></thead>
                <tbody>
                  {(data?.bills || []).map((b) => (
                    <tr key={b.id}>
                      <td className="mono strong">{b.bill_number || b.abstract_number}</td>
                      <td>{b.vendor}</td>
                      <td className="num strong">{inr(b.net_payable)}</td>
                      <td className="num" style={{ color: b.paid_amount > 0 ? 'var(--green)' : undefined }}>{inr(b.paid_amount)}</td>
                      <td><span className={`pill ${STATUS_PILL[b.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{String(b.status || '').replace(/_/g, ' ')}</span></td>
                      <td><Link className="btn xs primary" href={`/bills/${b.id}`}>Open →</Link></td>
                    </tr>
                  ))}
                  {!data?.bills?.length && <tr><td colSpan={6}><div className="empty">No bills yet.</div></td></tr>}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'payments' && (
            <div className="card table-wrap">
              <table className="tbl">
                <thead><tr><th>Bill</th><th>Vendor</th><th>Mode</th><th>Date</th><th className="num">Amount</th></tr></thead>
                <tbody>
                  {(data?.payments || []).map((p) => (
                    <tr key={p.id}>
                      <td><Link className="hl-link mono" href={`/bills/${p.bill_id}`}>{p.bill_number}</Link></td>
                      <td>{p.vendor}</td>
                      <td style={{ textTransform: 'capitalize' }}>{p.mode || '—'}</td>
                      <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(p.payment_date)}</td>
                      <td className="num strong" style={{ color: 'var(--green)' }}>{inr(p.amount)}</td>
                    </tr>
                  ))}
                  {!data?.payments?.length && <tr><td colSpan={5}><div className="empty">No payments yet.</div></td></tr>}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'wbs' && (
            <div className="card table-wrap">
              <table className="tbl">
                <thead><tr><th>WBS Code</th><th>Budget Head</th><th>Description</th><th>Status</th></tr></thead>
                <tbody>
                  {(data?.wbs_codes || []).map((w) => (
                    <tr key={w.id}>
                      <td className="mono strong">{w.code}</td>
                      <td>{w.budget_head || '—'}</td>
                      <td className="muted">{w.description || '—'}</td>
                      <td><span className={`pill ${w.is_active ? 'green' : 'gray'}`}>{w.is_active ? 'Active' : 'Off'}</span></td>
                    </tr>
                  ))}
                  {!data?.wbs_codes?.length && <tr><td colSpan={4}><div className="empty">No WBS codes found.</div></td></tr>}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'parties' && (
            <div className="card table-wrap">
              <table className="tbl">
                <thead><tr><th>Type</th><th>Name</th><th>Email / Phone</th><th>GSTIN</th></tr></thead>
                <tbody>
                  {(data?.clients || []).map((c) => (
                    <tr key={`c-${c.id}`}><td><span className="pill blue">Client</span></td><td className="strong">{c.name}</td><td className="muted">{c.email || c.phone || '—'}</td><td className="mono">{c.gstin || '—'}</td></tr>
                  ))}
                  {(data?.vendors || []).map((v) => (
                    <tr key={`v-${v.id}`}><td><span className="pill amber">Vendor</span></td><td className="strong">{v.name}</td><td className="muted">{v.email || v.phone || '—'}</td><td className="mono">{v.gstin || '—'}</td></tr>
                  ))}
                  {!data?.clients?.length && !data?.vendors?.length && <tr><td colSpan={4}><div className="empty">No clients or vendors yet.</div></td></tr>}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'users' && (
            <div className="card table-wrap">
              <table className="tbl">
                <thead><tr><th>Name</th><th>Email / Username</th><th>Role</th><th>Dept / Desig</th><th>Status</th></tr></thead>
                <tbody>
                  {(data?.users || []).map((u) => (
                    <tr key={u.id}>
                      <td className="strong">{u.name}</td>
                      <td className="muted">{u.email || u.username || '—'}</td>
                      <td><span className="pill blue">{u.role?.name || u.user_type}</span></td>
                      <td className="muted">{[u.department?.name, u.designation?.name].filter(Boolean).join(' · ') || '—'}</td>
                      <td><span className={`pill ${u.is_active ? 'green' : 'red'}`}>{u.is_active ? 'Active' : 'Inactive'}</span></td>
                    </tr>
                  ))}
                  {!data?.users?.length && <tr><td colSpan={5}><div className="empty">No users yet.</div></td></tr>}
                </tbody>
              </table>
            </div>
          )}

          {tab === 'bidding' && (
            <div className="card card-pad">
              {(data?.bids || []).length === 0 ? <div className="empty">No bidding records for this company.</div> : (
                <pre style={{ fontSize: 12, overflowX: 'auto' }}>{JSON.stringify(data.bids, null, 2)}</pre>
              )}
            </div>
          )}

          {tab === 'planning' && (
            <div className="card card-pad">
              {(data?.plan_tasks || []).length === 0 ? <div className="empty">No planning tasks for this company.</div> : (
                <pre style={{ fontSize: 12, overflowX: 'auto' }}>{JSON.stringify(data.plan_tasks, null, 2)}</pre>
              )}
            </div>
          )}

          {tab === 'invoices' && (
            <div className="card table-wrap">
              <table className="tbl">
                <thead><tr><th>Invoice No.</th><th>Plan</th><th>Gateway</th><th className="num">Amount</th><th>Status</th><th>Paid Date</th></tr></thead>
                <tbody>
                  {(data?.invoices || []).map((inv) => (
                    <tr key={inv.id}>
                      <td className="mono strong">{inv.invoice_number}</td>
                      <td>{inv.plan?.name || '—'}</td>
                      <td style={{ textTransform: 'capitalize' }}>{String(inv.gateway || '').replace('_', ' ')}</td>
                      <td className="num strong">{inr(inv.amount)}</td>
                      <td><span className={`pill ${STATUS_PILL[inv.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{inv.status}</span></td>
                      <td style={{ whiteSpace: 'nowrap' }}>{fmtDate(inv.paid_at)}</td>
                    </tr>
                  ))}
                  {!data?.invoices?.length && <tr><td colSpan={6}><div className="empty">No SaaS invoices yet.</div></td></tr>}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
