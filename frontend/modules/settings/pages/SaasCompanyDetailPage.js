'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { RowToggle, useExpandableRows } from '@/components/DataTableControls';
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
  const expand = useExpandableRows();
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

        <div className="project-workspace-content" style={{ minWidth: 0, maxWidth: '100%' }}>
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
            <div className="card">
              <div className="table-wrap">
                <table className="tbl responsive-tbl">
                  <thead>
                    <tr>
                      <th>Project</th>
                      <th className="col-extra">Code</th>
                      <th className="col-extra">Client</th>
                      <th className="col-extra">Status</th>
                      <th style={{ textAlign: 'right', width: 90 }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.projects || []).map((p) => {
                      const key = `p-${p.id}`;
                      const open = expand.isOpen(key);
                      return (
                        <Fragment key={key}>
                          <tr className={open ? 'row-expanded' : undefined}>
                            <td className="strong"><div className="row-lead"><RowToggle open={open} onClick={() => expand.toggle(key)} label={p.name} /><span>{p.name}</span></div></td>
                            <td className="col-extra mono muted">{p.short_code || '—'}</td>
                            <td className="col-extra">{p.client?.name || '—'}</td>
                            <td className="col-extra"><span className={`pill ${p.is_active ? 'green' : 'gray'}`}>{p.is_active ? 'Active' : 'Inactive'}</span></td>
                            <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}><Link className="btn xs primary" href={`/projects/${p.id}`}>Open →</Link></td>
                          </tr>
                          {open && (
                            <tr className="row-detail"><td colSpan={5}><div className="row-detail-grid">
                              <div className="row-detail-item"><span>Code</span><b className="mono">{p.short_code || '—'}</b></div>
                              <div className="row-detail-item"><span>Client</span><b>{p.client?.name || '—'}</b></div>
                              <div className="row-detail-item"><span>Status</span><span><span className={`pill ${p.is_active ? 'green' : 'gray'}`}>{p.is_active ? 'Active' : 'Inactive'}</span></span></div>
                            </div></td></tr>
                          )}
                        </Fragment>
                      );
                    })}
                    {!data?.projects?.length && <tr><td colSpan={5}><div className="empty">No projects yet.</div></td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'budgets' && (
            <div className="card">
              <div className="table-wrap">
                <table className="tbl responsive-tbl">
                  <thead>
                    <tr>
                      <th>Budget</th>
                      <th className="col-extra">Project / Tower</th>
                      <th className="num">Amount</th>
                      <th className="col-extra">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.budgets || []).map((b) => {
                      const key = `b-${b.id}`;
                      const open = expand.isOpen(key);
                      const proj = `${b.project?.name || '—'}${b.subproject?.name ? ` / ${b.subproject.name}` : ''}`;
                      return (
                        <Fragment key={key}>
                          <tr className={open ? 'row-expanded' : undefined}>
                            <td className="strong"><div className="row-lead"><RowToggle open={open} onClick={() => expand.toggle(key)} label={b.title || `Budget #${b.id}`} /><span>{b.title || `Budget #${b.id}`}</span></div></td>
                            <td className="col-extra">{proj}</td>
                            <td className="num strong">{inr(b.total_amount)}</td>
                            <td className="col-extra"><span className={`pill ${STATUS_PILL[b.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{b.status}</span></td>
                          </tr>
                          {open && (
                            <tr className="row-detail"><td colSpan={4}><div className="row-detail-grid">
                              <div className="row-detail-item"><span>Project / Tower</span><b>{proj}</b></div>
                              <div className="row-detail-item"><span>Status</span><span><span className={`pill ${STATUS_PILL[b.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{b.status}</span></span></div>
                            </div></td></tr>
                          )}
                        </Fragment>
                      );
                    })}
                    {!data?.budgets?.length && <tr><td colSpan={4}><div className="empty">No budgets yet.</div></td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'orders' && (
            <div className="card">
              <div className="table-wrap">
                <table className="tbl responsive-tbl">
                  <thead>
                    <tr>
                      <th className="col-extra">Type</th>
                      <th>Order No.</th>
                      <th className="col-extra">Vendor</th>
                      <th className="num">Amount</th>
                      <th className="col-extra">Status</th>
                      <th className="col-extra" style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ...(data?.work_orders || []).map((w) => ({ ...w, _kind: 'WO', _href: `/work-orders/${w.id}`, _pill: 'blue' })),
                      ...(data?.purchase_orders || []).map((p) => ({ ...p, _kind: 'PO', _href: `/purchase-orders/${p.id}`, _pill: 'green' })),
                    ].map((o) => {
                      const key = `${o._kind}-${o.id}`;
                      const open = expand.isOpen(key);
                      return (
                        <Fragment key={key}>
                          <tr className={open ? 'row-expanded' : undefined}>
                            <td className="col-extra"><span className={`pill ${o._pill}`}>{o._kind}</span></td>
                            <td className="mono strong"><div className="row-lead"><RowToggle open={open} onClick={() => expand.toggle(key)} label={o.order_number} /><Link className="hl-link mono wo-order-num-link" href={o._href}>{o.order_number}</Link></div></td>
                            <td className="col-extra">{o.vendor?.name || '—'}</td>
                            <td className="num strong">{inr(o.total_amount)}</td>
                            <td className="col-extra"><span className={`pill ${STATUS_PILL[o.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{o.status}</span></td>
                            <td className="col-extra" style={{ textAlign: 'right' }}><Link className="btn xs primary" href={o._href}>Open →</Link></td>
                          </tr>
                          {open && (
                            <tr className="row-detail"><td colSpan={6}><div className="row-detail-grid">
                              <div className="row-detail-item"><span>Type</span><span><span className={`pill ${o._pill}`}>{o._kind}</span></span></div>
                              <div className="row-detail-item"><span>Vendor</span><b>{o.vendor?.name || '—'}</b></div>
                              <div className="row-detail-item"><span>Status</span><span><span className={`pill ${STATUS_PILL[o.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{o.status}</span></span></div>
                              <div className="row-detail-item"><span>Action</span><Link className="btn xs primary" href={o._href}>Open →</Link></div>
                            </div></td></tr>
                          )}
                        </Fragment>
                      );
                    })}
                    {!data?.work_orders?.length && !data?.purchase_orders?.length && <tr><td colSpan={6}><div className="empty">No work orders or purchase orders yet.</div></td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'bills' && (
            <div className="card">
              <div className="table-wrap">
                <table className="tbl responsive-tbl">
                  <thead>
                    <tr>
                      <th>Bill / Abstract</th>
                      <th className="col-extra">Vendor</th>
                      <th className="num">Net Payable</th>
                      <th className="num col-extra">Paid</th>
                      <th className="col-extra">Status</th>
                      <th className="col-extra" style={{ textAlign: 'right' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.bills || []).map((b) => {
                      const key = `bill-${b.id}`;
                      const open = expand.isOpen(key);
                      const label = b.bill_number || b.abstract_number;
                      return (
                        <Fragment key={key}>
                          <tr className={open ? 'row-expanded' : undefined}>
                            <td className="mono strong"><div className="row-lead"><RowToggle open={open} onClick={() => expand.toggle(key)} label={label} /><Link className="hl-link mono wo-order-num-link" href={`/bills/${b.id}`}>{label}</Link></div></td>
                            <td className="col-extra">{b.vendor}</td>
                            <td className="num strong">{inr(b.net_payable)}</td>
                            <td className="num col-extra" style={{ color: b.paid_amount > 0 ? 'var(--green)' : undefined }}>{inr(b.paid_amount)}</td>
                            <td className="col-extra"><span className={`pill ${STATUS_PILL[b.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{String(b.status || '').replace(/_/g, ' ')}</span></td>
                            <td className="col-extra" style={{ textAlign: 'right' }}><Link className="btn xs primary" href={`/bills/${b.id}`}>Open →</Link></td>
                          </tr>
                          {open && (
                            <tr className="row-detail"><td colSpan={6}><div className="row-detail-grid">
                              <div className="row-detail-item"><span>Vendor</span><b>{b.vendor}</b></div>
                              <div className="row-detail-item"><span>Paid</span><b style={{ color: b.paid_amount > 0 ? 'var(--green)' : undefined }}>{inr(b.paid_amount)}</b></div>
                              <div className="row-detail-item"><span>Status</span><span><span className={`pill ${STATUS_PILL[b.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{String(b.status || '').replace(/_/g, ' ')}</span></span></div>
                              <div className="row-detail-item"><span>Action</span><Link className="btn xs primary" href={`/bills/${b.id}`}>Open →</Link></div>
                            </div></td></tr>
                          )}
                        </Fragment>
                      );
                    })}
                    {!data?.bills?.length && <tr><td colSpan={6}><div className="empty">No bills yet.</div></td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'payments' && (
            <div className="card">
              <div className="table-wrap">
                <table className="tbl responsive-tbl">
                  <thead>
                    <tr>
                      <th>Bill</th>
                      <th className="col-extra">Vendor</th>
                      <th className="col-extra">Mode</th>
                      <th className="col-extra">Date</th>
                      <th className="num">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.payments || []).map((p) => {
                      const key = `pay-${p.id}`;
                      const open = expand.isOpen(key);
                      return (
                        <Fragment key={key}>
                          <tr className={open ? 'row-expanded' : undefined}>
                            <td><div className="row-lead"><RowToggle open={open} onClick={() => expand.toggle(key)} label={p.bill_number} /><Link className="hl-link mono wo-order-num-link" href={`/bills/${p.bill_id}`}>{p.bill_number}</Link></div></td>
                            <td className="col-extra">{p.vendor}</td>
                            <td className="col-extra" style={{ textTransform: 'capitalize' }}>{p.mode || '—'}</td>
                            <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{fmtDate(p.payment_date)}</td>
                            <td className="num strong" style={{ color: 'var(--green)' }}>{inr(p.amount)}</td>
                          </tr>
                          {open && (
                            <tr className="row-detail"><td colSpan={5}><div className="row-detail-grid">
                              <div className="row-detail-item"><span>Vendor</span><b>{p.vendor}</b></div>
                              <div className="row-detail-item"><span>Mode</span><b style={{ textTransform: 'capitalize' }}>{p.mode || '—'}</b></div>
                              <div className="row-detail-item"><span>Date</span><b>{fmtDate(p.payment_date)}</b></div>
                            </div></td></tr>
                          )}
                        </Fragment>
                      );
                    })}
                    {!data?.payments?.length && <tr><td colSpan={5}><div className="empty">No payments yet.</div></td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'wbs' && (
            <div className="card">
              <div className="table-wrap">
                <table className="tbl responsive-tbl">
                  <thead>
                    <tr>
                      <th>WBS Code</th>
                      <th className="col-extra">Budget Head</th>
                      <th className="col-extra">Description</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.wbs_codes || []).map((w) => {
                      const key = `wbs-${w.id}`;
                      const open = expand.isOpen(key);
                      return (
                        <Fragment key={key}>
                          <tr className={open ? 'row-expanded' : undefined}>
                            <td className="mono strong"><div className="row-lead"><RowToggle open={open} onClick={() => expand.toggle(key)} label={w.code} /><span>{w.code}</span></div></td>
                            <td className="col-extra">{w.budget_head || '—'}</td>
                            <td className="col-extra muted">{w.description || '—'}</td>
                            <td><span className={`pill ${w.is_active ? 'green' : 'gray'}`}>{w.is_active ? 'Active' : 'Off'}</span></td>
                          </tr>
                          {open && (
                            <tr className="row-detail"><td colSpan={4}><div className="row-detail-grid">
                              <div className="row-detail-item"><span>Budget Head</span><b>{w.budget_head || '—'}</b></div>
                              <div className="row-detail-item span-2"><span>Description</span><b>{w.description || '—'}</b></div>
                            </div></td></tr>
                          )}
                        </Fragment>
                      );
                    })}
                    {!data?.wbs_codes?.length && <tr><td colSpan={4}><div className="empty">No WBS codes found.</div></td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'parties' && (
            <div className="card">
              <div className="table-wrap">
                <table className="tbl responsive-tbl">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th>Type</th>
                      <th className="col-extra">Email / Phone</th>
                      <th className="col-extra">GSTIN</th>
                    </tr>
                  </thead>
                  <tbody>
                    {[
                      ...(data?.clients || []).map((c) => ({ ...c, _type: 'Client', _pill: 'blue' })),
                      ...(data?.vendors || []).map((v) => ({ ...v, _type: 'Vendor', _pill: 'amber' })),
                    ].map((pt) => {
                      const key = `${pt._type}-${pt.id}`;
                      const open = expand.isOpen(key);
                      return (
                        <Fragment key={key}>
                          <tr className={open ? 'row-expanded' : undefined}>
                            <td className="strong"><div className="row-lead"><RowToggle open={open} onClick={() => expand.toggle(key)} label={pt.name} /><span>{pt.name}</span></div></td>
                            <td><span className={`pill ${pt._pill}`}>{pt._type}</span></td>
                            <td className="col-extra muted">{pt.email || pt.phone || '—'}</td>
                            <td className="col-extra mono">{pt.gstin || '—'}</td>
                          </tr>
                          {open && (
                            <tr className="row-detail"><td colSpan={4}><div className="row-detail-grid">
                              <div className="row-detail-item"><span>Email / Phone</span><b>{pt.email || pt.phone || '—'}</b></div>
                              <div className="row-detail-item"><span>GSTIN</span><b className="mono">{pt.gstin || '—'}</b></div>
                            </div></td></tr>
                          )}
                        </Fragment>
                      );
                    })}
                    {!data?.clients?.length && !data?.vendors?.length && <tr><td colSpan={4}><div className="empty">No clients or vendors yet.</div></td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {tab === 'users' && (
            <div className="card">
              <div className="table-wrap">
                <table className="tbl responsive-tbl">
                  <thead>
                    <tr>
                      <th>Name</th>
                      <th className="col-extra">Email / Username</th>
                      <th className="col-extra">Role</th>
                      <th className="col-extra">Dept / Desig</th>
                      <th>Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.users || []).map((u) => {
                      const key = `u-${u.id}`;
                      const open = expand.isOpen(key);
                      const deptDesig = [u.department?.name, u.designation?.name].filter(Boolean).join(' · ') || '—';
                      return (
                        <Fragment key={key}>
                          <tr className={open ? 'row-expanded' : undefined}>
                            <td className="strong"><div className="row-lead"><RowToggle open={open} onClick={() => expand.toggle(key)} label={u.name} /><span>{u.name}</span></div></td>
                            <td className="col-extra muted">{u.email || u.username || '—'}</td>
                            <td className="col-extra"><span className="pill blue">{u.role?.name || u.user_type}</span></td>
                            <td className="col-extra muted">{deptDesig}</td>
                            <td><span className={`pill ${u.is_active ? 'green' : 'red'}`}>{u.is_active ? 'Active' : 'Inactive'}</span></td>
                          </tr>
                          {open && (
                            <tr className="row-detail"><td colSpan={5}><div className="row-detail-grid">
                              <div className="row-detail-item"><span>Email / Username</span><b>{u.email || u.username || '—'}</b></div>
                              <div className="row-detail-item"><span>Role</span><span><span className="pill blue">{u.role?.name || u.user_type}</span></span></div>
                              <div className="row-detail-item span-2"><span>Dept / Desig</span><b>{deptDesig}</b></div>
                            </div></td></tr>
                          )}
                        </Fragment>
                      );
                    })}
                    {!data?.users?.length && <tr><td colSpan={5}><div className="empty">No users yet.</div></td></tr>}
                  </tbody>
                </table>
              </div>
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
            <div className="card">
              <div className="table-wrap">
                <table className="tbl responsive-tbl">
                  <thead>
                    <tr>
                      <th>Invoice No.</th>
                      <th className="col-extra">Plan</th>
                      <th className="col-extra">Gateway</th>
                      <th className="num">Amount</th>
                      <th className="col-extra">Status</th>
                      <th className="col-extra">Paid Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {(data?.invoices || []).map((inv) => {
                      const key = `inv-${inv.id}`;
                      const open = expand.isOpen(key);
                      return (
                        <Fragment key={key}>
                          <tr className={open ? 'row-expanded' : undefined}>
                            <td className="mono strong"><div className="row-lead"><RowToggle open={open} onClick={() => expand.toggle(key)} label={inv.invoice_number} /><span>{inv.invoice_number}</span></div></td>
                            <td className="col-extra">{inv.plan?.name || '—'}</td>
                            <td className="col-extra" style={{ textTransform: 'capitalize' }}>{String(inv.gateway || '').replace('_', ' ')}</td>
                            <td className="num strong">{inr(inv.amount)}</td>
                            <td className="col-extra"><span className={`pill ${STATUS_PILL[inv.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{inv.status}</span></td>
                            <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{fmtDate(inv.paid_at)}</td>
                          </tr>
                          {open && (
                            <tr className="row-detail"><td colSpan={6}><div className="row-detail-grid">
                              <div className="row-detail-item"><span>Plan</span><b>{inv.plan?.name || '—'}</b></div>
                              <div className="row-detail-item"><span>Gateway</span><b style={{ textTransform: 'capitalize' }}>{String(inv.gateway || '').replace('_', ' ')}</b></div>
                              <div className="row-detail-item"><span>Status</span><span><span className={`pill ${STATUS_PILL[inv.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{inv.status}</span></span></div>
                              <div className="row-detail-item"><span>Paid Date</span><b>{fmtDate(inv.paid_at)}</b></div>
                            </div></td></tr>
                          )}
                        </Fragment>
                      );
                    })}
                    {!data?.invoices?.length && <tr><td colSpan={6}><div className="empty">No SaaS invoices yet.</div></td></tr>}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
