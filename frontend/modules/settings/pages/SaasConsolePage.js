'use client';

import { Fragment, useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import Modal from '@/components/Modal';
import { usePagedTable, useExpandableRows, RowToggle, TableToolbar, TablePager } from '@/components/DataTableControls';
import { apiDelete, apiGet, apiPost, apiPostForm, apiPut } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { confirmAction } from '@/lib/sweet-alert';
import { inr, fmtDate, fmtDateTime } from '@/lib/format';
import {
  IcActivity,
  IcBill,
  IcBuilding,
  IcDownload,
  IcEdit,
  IcEye,
  IcGrid,
  IcMenu,
  IcPlus,
  IcSettings,
  IcShield,
  IcTrash,
  IcX,
} from '@/components/Icons';

const STATUS_PILL = { active: 'green', trial: 'amber', suspended: 'red', paid: 'green', pending: 'amber', failed: 'red' };

const GATEWAY_LABEL = {
  stripe: 'Stripe',
  razorpay: 'Razorpay',
  phonepe: 'PhonePe',
  paytm: 'Paytm',
  amazon_pay: 'Amazon Pay',
  cashfree: 'Cashfree',
  hdfc: 'HDFC SmartGateway',
  icici: 'ICICI Eazypay',
  bank_transfer: 'Bank Transfer',
};

const EMPTY_TENANT = {
  company_name: '', owner_name: '', owner_email: '', owner_password: '', phone: '', custom_domain: '',
  plan_id: '', billing_cycle: 'monthly', status: 'trial', trial_ends_at: '', renewal_date: '',
  modules_override: {}, notes: '',
};
const EMPTY_PLAN = {
  name: '', description: '', monthly_price: 0, yearly_price: 0, trial_days: 14,
  max_users: 10, max_projects: 5, max_storage_mb: 2048, modules: ['core', 'estimate', 'order', 'billing', 'settings'],
  is_addon: false, is_active: true,
};
const EMPTY_COUPON = { code: '', discount_type: 'percent', discount_value: 10, max_uses: '', expires_at: '', is_active: true };
const EMPTY_INVOICE = { tenant_id: '', plan_id: '', amount: '', gateway: 'bank_transfer', reference: '', status: 'paid', paid_at: '' };

export default function SaasConsolePage() {
  const toast = useToast();
  const [tab, setTab] = useState('tenants');
  const [subnavOpen, setSubnavOpen] = useState(false);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [tenantModal, setTenantModal] = useState(null);
  const [planModal, setPlanModal] = useState(null);
  const [couponModal, setCouponModal] = useState(null);
  const [invoiceModal, setInvoiceModal] = useState(null);
  const [viewInvoice, setViewInvoice] = useState(null);
  const [companyData, setCompanyData] = useState(null);
  const [companyDataTab, setCompanyDataTab] = useState('users');
  const [companyLoading, setCompanyLoading] = useState(false);
  const [gateways, setGateways] = useState({});

  // Transaction History filters
  const [txSearch, setTxSearch] = useState('');
  const [txGateway, setTxGateway] = useState('all');
  const [txStatus, setTxStatus] = useState('all');

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiGet('/saas/overview');
      setData(res);
      setGateways(res.gateways || {});
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const openTab = (next) => {
    setTab(next);
    setSubnavOpen(false);
  };

  const saveTenant = async () => {
    if (!tenantModal.company_name?.trim()) { toast('Enter company name', 'err'); return; }
    setBusy(true);
    try {
      if (tenantModal.logoFile) {
        const fd = new FormData();
        Object.entries(tenantModal).forEach(([k, v]) => {
          if (['logoFile', 'logoPreview', 'logo_url', 'plan', 'users_count', 'projects_count', 'invoices_count'].includes(k)) return;
          if (k === 'modules_override') {
            Object.entries(v || {}).forEach(([mk, mv]) => fd.append(`modules_override[${mk}]`, mv ? '1' : '0'));
            return;
          }
          if (v === null || v === undefined || v === '') return;
          fd.append(k, String(v));
        });
        fd.append('logo', tenantModal.logoFile);
        if (tenantModal.id) {
          fd.append('_method', 'PUT');
          await apiPostForm(`/saas/tenants/${tenantModal.id}`, fd);
        } else {
          await apiPostForm('/saas/tenants', fd);
        }
      } else {
        const payload = { ...tenantModal, plan_id: tenantModal.plan_id || null };
        delete payload.logoFile;
        delete payload.logoPreview;
        delete payload.logo_url;
        if (tenantModal.id) await apiPut(`/saas/tenants/${tenantModal.id}`, payload);
        else await apiPost('/saas/tenants', payload);
      }
      toast(tenantModal.id ? 'Company updated' : 'Company created');
      setTenantModal(null);
      await load();
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const openCompanyData = async (t) => {
    setCompanyDataTab('users');
    setCompanyLoading(true);
    setCompanyData({ tenant: t });
    try {
      const res = await apiGet(`/saas/tenants/${t.id}/data`);
      setCompanyData(res);
    } catch (e) {
      toast(errMsg(e), 'err');
      setCompanyData(null);
    } finally {
      setCompanyLoading(false);
    }
  };

  const toggleTenantStatus = async (t) => {
    const next = t.status === 'suspended' ? 'active' : 'suspended';
    if (!(await confirmAction(`${next === 'suspended' ? 'Suspend' : 'Activate'} "${t.company_name}"?`, { confirmText: next === 'suspended' ? 'Suspend' : 'Activate', danger: next === 'suspended' }))) return;
    try {
      await apiPut(`/saas/tenants/${t.id}`, { ...t, status: next });
      toast(`Company ${next}`);
      await load();
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const deleteTenant = async (t) => {
    if (!(await confirmAction(`Delete company "${t.company_name}"?`, { confirmText: 'Delete', danger: true }))) return;
    try { await apiDelete(`/saas/tenants/${t.id}`); toast('Company deleted'); await load(); } catch (e) { toast(errMsg(e), 'err'); }
  };

  const savePlan = async () => {
    if (!planModal.name?.trim()) { toast('Enter plan name', 'err'); return; }
    setBusy(true);
    try {
      if (planModal.id) await apiPut(`/saas/plans/${planModal.id}`, planModal);
      else await apiPost('/saas/plans', planModal);
      toast(planModal.id ? 'Plan updated' : 'Plan created');
      setPlanModal(null);
      await load();
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const togglePlanActive = async (p) => {
    try {
      await apiPut(`/saas/plans/${p.id}`, { ...p, is_active: !p.is_active });
      toast(`Plan ${!p.is_active ? 'activated' : 'deactivated'}`);
      await load();
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const deletePlan = async (p) => {
    if ((p.tenants_count || 0) > 0 || (p.invoices_count || 0) > 0) {
      toast('Plan is in use — deactivate it instead to maintain history.', 'err');
      return;
    }
    if (!(await confirmAction(`Delete plan "${p.name}"?`, { confirmText: 'Delete', danger: true }))) return;
    try { await apiDelete(`/saas/plans/${p.id}`); toast('Plan deleted'); await load(); } catch (e) { toast(errMsg(e), 'err'); }
  };

  const saveCoupon = async () => {
    if (!couponModal.code?.trim()) { toast('Enter coupon code', 'err'); return; }
    setBusy(true);
    try {
      await apiPost('/saas/coupons', { ...couponModal, max_uses: couponModal.max_uses || null });
      toast('Coupon created');
      setCouponModal(null);
      await load();
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const deleteCoupon = async (c) => {
    if (!(await confirmAction(`Delete coupon "${c.code}"?`, { confirmText: 'Delete', danger: true }))) return;
    try { await apiDelete(`/saas/coupons/${c.id}`); toast('Coupon deleted'); await load(); } catch (e) { toast(errMsg(e), 'err'); }
  };

  const saveInvoice = async () => {
    if (!invoiceModal.tenant_id || !invoiceModal.amount) { toast('Select company and amount', 'err'); return; }
    setBusy(true);
    try {
      await apiPost('/saas/invoices', { ...invoiceModal, plan_id: invoiceModal.plan_id || null, amount: Number(invoiceModal.amount) });
      toast('Payment & invoice recorded');
      setInvoiceModal(null);
      await load();
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const saveGateways = async () => {
    setBusy(true);
    try {
      await apiPut('/saas/gateways', gateways);
      toast('All payment gateway settings saved');
      await load();
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const togglePlanModule = (modKey) => {
    setPlanModal((prev) => {
      const list = prev.modules || [];
      const has = list.includes(modKey);
      return { ...prev, modules: has ? list.filter((k) => k !== modKey) : [...list, modKey] };
    });
  };

  const setTenantModOverride = (modKey, val) => {
    setTenantModal((prev) => {
      const next = { ...(prev.modules_override || {}) };
      if (val === 'plan') delete next[modKey];
      else next[modKey] = val === 'on';
      return { ...prev, modules_override: next };
    });
  };

  const s = data?.summary || {};
  const modules = data?.modules || [];
  const plans = data?.plans || [];
  const tenants = data?.tenants || [];
  const coupons = data?.coupons || [];
  const invoices = data?.invoices || [];
  const transactions = data?.transactions || [];
  const history = data?.history || [];

  const filteredTx = useMemo(() => {
    const q = txSearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (txGateway !== 'all' && tx.gateway !== txGateway) return false;
      if (txStatus !== 'all' && tx.status !== txStatus) return false;
      if (!q) return true;
      return `${tx.invoice_number} ${tx.tenant_name} ${tx.plan_name} ${tx.reference || ''} ${tx.gateway}`.toLowerCase().includes(q);
    });
  }, [transactions, txSearch, txGateway, txStatus]);

  const tenantTbl = usePagedTable(tenants, (t) => `${t.company_name} ${t.owner_name || ''} ${t.owner_email || ''} ${t.custom_domain || ''} ${t.plan?.name || ''}`);
  const couponTbl = usePagedTable(coupons, (c) => `${c.code} ${c.discount_type}`);
  const invoiceTbl = usePagedTable(invoices, (i) => `${i.invoice_number} ${i.tenant?.company_name || ''} ${i.plan?.name || ''} ${i.gateway}`);
  const txTbl = usePagedTable(filteredTx, (tx) => `${tx.invoice_number} ${tx.tenant_name} ${tx.plan_name} ${tx.reference || ''} ${tx.gateway}`);
  const historyTbl = usePagedTable(history, (h) => `${h.action} ${h.description} ${h.user_name || ''}`);

  const tenantExp = useExpandableRows();
  const couponExp = useExpandableRows();
  const invoiceExp = useExpandableRows();
  const txExp = useExpandableRows();
  const historyExp = useExpandableRows();

  const navGroups = [
    {
      label: 'Platform',
      items: [
        { key: 'tenants', label: 'Companies', icon: IcBuilding, count: tenants.length },
        { key: 'plans', label: 'Plans & Add-ons', icon: IcGrid, count: plans.length },
        { key: 'coupons', label: 'Coupons', icon: IcShield, count: coupons.length },
      ],
    },
    {
      label: 'Billing & Payments',
      items: [
        { key: 'invoices', label: 'Invoices', icon: IcBill, count: invoices.length },
        { key: 'transactions', label: 'Transactions', icon: IcBill, count: transactions.length },
        { key: 'gateways', label: 'Payment Gateways', icon: IcSettings },
      ],
    },
    {
      label: 'Audit',
      items: [
        { key: 'history', label: 'SaaS History', icon: IcActivity, count: history.length },
      ],
    },
  ];

  const activeGatewaysCount = [
    'stripe_enabled', 'razorpay_enabled', 'phonepe_enabled', 'paytm_enabled',
    'amazon_pay_enabled', 'cashfree_enabled', 'hdfc_enabled', 'icici_enabled', 'bank_transfer_enabled',
  ].filter((k) => gateways[k]).length;

  const currentLabel = navGroups.flatMap((g) => g.items).find((i) => i.key === tab)?.label || 'Companies';

  return (
    <AppShell title="SaaS Control" crumbs={<><b>Home</b> • <b>SaaS Control</b></>}>
      <div className="page-head">
        <div>
          <h1>SaaS Control Panel</h1>
          <span className="sub">Super Admin console — companies, plans, coupons, payment gateways, transactions, invoices &amp; audit history.</span>
        </div>
        <div className="actions" style={{ gap: 8, flexWrap: 'wrap' }}>
          {tab === 'tenants' && <button type="button" className="btn primary" onClick={() => setTenantModal({ ...EMPTY_TENANT, plan_id: plans[0]?.id || '' })}><IcPlus /> New Company</button>}
          {tab === 'plans' && <button type="button" className="btn primary" onClick={() => setPlanModal({ ...EMPTY_PLAN })}><IcPlus /> New Plan</button>}
          {tab === 'coupons' && <button type="button" className="btn primary" onClick={() => setCouponModal({ ...EMPTY_COUPON })}><IcPlus /> New Coupon</button>}
          {(tab === 'invoices' || tab === 'transactions') && (
            <button type="button" className="btn primary" onClick={() => setInvoiceModal({ ...EMPTY_INVOICE, tenant_id: tenants[0]?.id || '', plan_id: plans[0]?.id || '' })}>
              <IcPlus /> Record Payment
            </button>
          )}
        </div>
      </div>

      {/* KPI Strip — 5 balanced cards on desktop, 2+2+1 full-width Revenue on mobile */}
      <div className="saas-kpi-strip mb14">
        <div className="stat blue" style={{ padding: '10px 12px' }}><div className="lbl">Companies</div><div className="val">{s.total_tenants || 0}</div><div className="sub">{s.active_tenants || 0} active · {s.trial_tenants || 0} trial</div></div>
        <div className="stat red" style={{ padding: '10px 12px' }}><div className="lbl">Suspended</div><div className="val">{s.suspended_tenants || 0}</div><div className="sub">blocked access</div></div>
        <div className="stat" style={{ padding: '10px 12px' }}><div className="lbl">Gateways On</div><div className="val">{activeGatewaysCount} / 9</div><div className="sub">configured</div></div>
        <div className="stat amber" style={{ padding: '10px 12px' }}><div className="lbl">Transactions</div><div className="val">{s.total_transactions || 0}</div><div className="sub">pending {inr(s.pending_revenue || 0)}</div></div>
        <div className="stat green saas-kpi-last" style={{ padding: '10px 12px' }}><div className="lbl">Revenue</div><div className="val">{inr(s.total_revenue || 0)}</div><div className="sub">paid invoices</div></div>
      </div>

      <button type="button" className="project-subnav-toggle" onClick={() => setSubnavOpen(true)} aria-expanded={subnavOpen}>
        <span className="toggle-left"><IcMenu /> Sections</span>
        <span className="toggle-current">{currentLabel}</span>
      </button>

      <div className="project-workspace">
        {subnavOpen && <button type="button" className="project-subnav-backdrop" aria-label="Close sections" onClick={() => setSubnavOpen(false)} />}

        <aside className={`card project-subnav ${subnavOpen ? 'open' : ''}`} aria-label="SaaS Control Sections">
          <div className="project-subnav-mobile-head">
            <strong>SaaS Control</strong>
            <button type="button" className="close-btn" onClick={() => setSubnavOpen(false)} aria-label="Close"><IcX /></button>
          </div>
          <div className="project-subnav-active-tower">
            <div className="t-name">SaaS Control</div>
            <div className="t-meta">Platform Owner · Super Admin</div>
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
          {loading && !data ? (
            <div className="card card-pad" style={{ padding: 40, textAlign: 'center' }}><span className="spinner" /> Loading…</div>
          ) : null}

          {/* 1. Companies / Workspaces */}
          {tab === 'tenants' && data && (
            <div className="card">
              <TableToolbar table={tenantTbl} placeholder="Search company, owner, domain…" statuses={['active', 'trial', 'suspended']} statusLabel={(s) => s.charAt(0).toUpperCase() + s.slice(1)} />
              <div className="table-wrap">
                <table className="tbl responsive-tbl">
                  <thead>
                    <tr>
                      <th>Company / Owner</th>
                      <th className="col-extra">Domain</th>
                      <th className="col-extra">Plan</th>
                      <th className="col-extra" style={{ whiteSpace: 'nowrap' }}>Renewal / Trial</th>
                      <th className="num">Status</th>
                      <th className="col-extra" style={{ width: 170 }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {tenantTbl.rows.map((t) => {
                      const open = tenantExp.isOpen(t.id);
                      const inUse = (t.users_count || 0) > 0 || (t.projects_count || 0) > 0 || (t.invoices_count || 0) > 0;
                      const actionsEl = (
                        <div className="flex" style={{ gap: 5, flexWrap: 'wrap' }}>
                          <Link className="btn xs primary icon-action" title="Open full company workspace" href={`/saas/companies/${t.id}`}><IcEye /></Link>
                          <button type="button" className="btn xs icon-action" title="Edit & Module Overrides" onClick={() => setTenantModal({ ...t, owner_password: '', plan_id: t.plan_id || '', modules_override: t.modules_override || {} })}><IcEdit /></button>
                          <button type="button" className={`btn xs ${t.status === 'suspended' ? 'green' : 'warning'}`} onClick={() => toggleTenantStatus(t)}>
                            {t.status === 'suspended' ? 'Activate' : 'Suspend'}
                          </button>
                          {!inUse && (
                            <button type="button" className="btn xs danger icon-action" title="Delete" onClick={() => deleteTenant(t)}><IcTrash /></button>
                          )}
                        </div>
                      );
                      return (
                        <Fragment key={t.id}>
                          <tr className={open ? 'row-expanded' : undefined}>
                            <td>
                              <div className="row-primary-cell">
                                <RowToggle open={open} onClick={() => tenantExp.toggle(t.id)} label={t.company_name} />
                                <div style={{ minWidth: 0 }}>
                                  <Link className="hl-link strong" style={{ fontSize: 13.5 }} href={`/saas/companies/${t.id}`}>{t.company_name}</Link>
                                  <div className="muted" style={{ fontSize: 11.5, overflowWrap: 'anywhere' }}>{t.owner_name || '—'}{t.owner_email ? ` • ${t.owner_email}` : ''}</div>
                                </div>
                              </div>
                            </td>
                            <td className="mono col-extra" style={{ fontSize: 12 }}>{t.custom_domain || '—'}</td>
                            <td className="col-extra">
                              <span className="pill blue" style={{ fontSize: 11 }}>{t.plan?.name || 'No plan'}</span>
                              <div className="muted" style={{ fontSize: 11, textTransform: 'capitalize' }}>{t.billing_cycle}</div>
                            </td>
                            <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{t.status === 'trial' ? fmtDate(t.trial_ends_at) : fmtDate(t.renewal_date)}</td>
                            <td className="num"><span className={`pill ${STATUS_PILL[t.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{t.status}</span></td>
                            <td className="col-extra">{actionsEl}</td>
                          </tr>
                          {open && (
                            <tr className="row-detail">
                              <td colSpan={6}>
                                <div className="row-detail-grid">
                                  <div className="row-detail-item"><span>Login</span>{t.has_login ? <span className="pill green" style={{ fontSize: 10 }}>✓ Active</span> : <span className="pill gray" style={{ fontSize: 10 }}>No login</span>}</div>
                                  <div className="row-detail-item"><span>Domain</span><b className="mono">{t.custom_domain || '—'}</b></div>
                                  <div className="row-detail-item"><span>Plan</span><b>{t.plan?.name || 'No plan'} ({t.billing_cycle})</b></div>
                                  <div className="row-detail-item"><span>{t.status === 'trial' ? 'Trial Ends' : 'Renewal'}</span><b>{t.status === 'trial' ? fmtDate(t.trial_ends_at) : fmtDate(t.renewal_date)}</b></div>
                                  <div className="row-detail-item span-2"><span>Actions</span>{actionsEl}</div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                    {tenantTbl.filteredCount === 0 && <tr><td colSpan={6}><div className="empty">{tenantTbl.isFiltered ? 'No matching companies.' : 'No companies yet.'}</div></td></tr>}
                  </tbody>
                </table>
              </div>
              <TablePager table={tenantTbl} />
            </div>
          )}

          {/* 2. Plans & Add-ons */}
          {tab === 'plans' && data && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(280px, 100%), 1fr))', gap: 12 }}>
              {plans.map((p) => (
                <div key={p.id} className="card card-pad" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  <div className="flex-between">
                    <div>
                      <h3 className="card-title" style={{ margin: 0 }}>{p.name} {p.is_addon && <span className="pill amber" style={{ fontSize: 10 }}>Add-on</span>}</h3>
                      <div className="muted" style={{ fontSize: 12 }}>{p.description || '—'}</div>
                    </div>
                    <span className={`pill ${p.is_active ? 'green' : 'gray'}`}>{p.is_active ? 'Active' : 'Off'}</span>
                  </div>
                  <div style={{ display: 'flex', gap: 14, alignItems: 'baseline' }}>
                    <b style={{ fontSize: 20 }}>{inr(p.monthly_price)}<span className="muted" style={{ fontSize: 11 }}>/mo</span></b>
                    <span className="muted" style={{ fontSize: 12 }}>{inr(p.yearly_price)}/yr</span>
                  </div>
                  <div className="muted" style={{ fontSize: 12 }}>
                    {p.max_users} users • {p.max_projects} projects • {p.max_storage_mb} MB • {p.trial_days}d trial
                  </div>
                  <div className="flex" style={{ gap: 5, flexWrap: 'wrap' }}>
                    {(p.modules || []).map((mk) => <span key={mk} className="pill blue" style={{ fontSize: 10, textTransform: 'capitalize' }}>{mk}</span>)}
                  </div>
                  <div className="flex-between" style={{ marginTop: 'auto', paddingTop: 8, borderTop: '1px solid var(--border)', gap: 6, flexWrap: 'wrap' }}>
                    <span className="muted" style={{ fontSize: 11.5 }}>{p.tenants_count || 0} companies{(p.invoices_count || 0) > 0 ? ` · ${p.invoices_count} inv.` : ''}</span>
                    <div className="flex" style={{ gap: 5 }}>
                      <button type="button" className="btn xs icon-action" title="Edit plan" onClick={() => setPlanModal({ ...p, modules: p.modules || [] })}><IcEdit /></button>
                      <button type="button" className={`btn xs ${p.is_active ? 'warning' : 'green'}`} onClick={() => togglePlanActive(p)}>
                        {p.is_active ? 'Deactivate' : 'Activate'}
                      </button>
                      {(p.tenants_count || 0) === 0 && (p.invoices_count || 0) === 0 && (
                        <button type="button" className="btn xs danger icon-action" title="Delete" onClick={() => deletePlan(p)}><IcTrash /></button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* 3. Coupons */}
          {tab === 'coupons' && data && (
            <div className="card">
              <TableToolbar table={couponTbl} placeholder="Search coupon code…" />
              <div className="table-wrap">
                <table className="tbl responsive-tbl">
                  <thead><tr><th>Code</th><th className="num">Discount</th><th className="col-extra">Usage</th><th className="col-extra">Expires</th><th className="col-extra">Status</th><th className="col-extra" style={{ width: 60 }}></th></tr></thead>
                  <tbody>
                    {couponTbl.rows.map((c) => {
                      const open = couponExp.isOpen(c.id);
                      return (
                        <Fragment key={c.id}>
                          <tr className={open ? 'row-expanded' : undefined}>
                            <td>
                              <div className="row-primary-cell">
                                <RowToggle open={open} onClick={() => couponExp.toggle(c.id)} label={c.code} />
                                <span className="mono strong">{c.code}</span>
                              </div>
                            </td>
                            <td className="num strong">{c.discount_type === 'percent' ? `${c.discount_value}%` : inr(c.discount_value)}</td>
                            <td className="col-extra">{c.used_count} / {c.max_uses || '∞'}</td>
                            <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{fmtDate(c.expires_at)}</td>
                            <td className="col-extra"><span className={`pill ${c.is_active ? 'green' : 'gray'}`}>{c.is_active ? 'Active' : 'Off'}</span></td>
                            <td className="col-extra">{(c.used_count || 0) === 0 ? <button type="button" className="btn xs danger icon-action" title="Delete" onClick={() => deleteCoupon(c)}><IcTrash /></button> : <span className="pill gray" style={{ fontSize: 9.5 }}>In use</span>}</td>
                          </tr>
                          {open && (
                            <tr className="row-detail"><td colSpan={6}><div className="row-detail-grid">
                              <div className="row-detail-item"><span>Usage</span><b>{c.used_count} / {c.max_uses || '∞'}</b></div>
                              <div className="row-detail-item"><span>Expires</span><b>{fmtDate(c.expires_at)}</b></div>
                              <div className="row-detail-item"><span>Status</span><span className={`pill ${c.is_active ? 'green' : 'gray'}`}>{c.is_active ? 'Active' : 'Off'}</span></div>
                              <div className="row-detail-item"><span>Action</span><button type="button" className="btn xs danger" onClick={() => deleteCoupon(c)}>Delete</button></div>
                            </div></td></tr>
                          )}
                        </Fragment>
                      );
                    })}
                    {couponTbl.filteredCount === 0 && <tr><td colSpan={6}><div className="empty">No coupons created yet.</div></td></tr>}
                  </tbody>
                </table>
              </div>
              <TablePager table={couponTbl} />
            </div>
          )}

          {/* 4. Invoices */}
          {tab === 'invoices' && data && (
            <div className="card">
              <TableToolbar table={invoiceTbl} placeholder="Search invoice, company, gateway…" statuses={['paid', 'pending', 'failed']} statusLabel={(s) => s.charAt(0).toUpperCase() + s.slice(1)} />
              <div className="table-wrap">
                <table className="tbl responsive-tbl">
                  <thead>
                    <tr>
                      <th>Invoice</th>
                      <th className="col-extra">Company</th>
                      <th className="col-extra">Plan</th>
                      <th className="col-extra">Gateway</th>
                      <th className="num">Amount</th>
                      <th className="col-extra">Status</th>
                      <th className="col-extra" style={{ whiteSpace: 'nowrap' }}>Paid Date</th>
                      <th className="col-extra" style={{ width: 64 }}></th>
                    </tr>
                  </thead>
                  <tbody>
                    {invoiceTbl.rows.map((inv) => {
                      const open = invoiceExp.isOpen(inv.id);
                      return (
                        <Fragment key={inv.id}>
                          <tr className={open ? 'row-expanded' : undefined}>
                            <td>
                              <div className="row-primary-cell">
                                <RowToggle open={open} onClick={() => invoiceExp.toggle(inv.id)} label={inv.invoice_number} />
                                <div>
                                  <div className="mono strong">{inv.invoice_number}</div>
                                  <div className="muted" style={{ fontSize: 11 }}>{inv.tenant?.company_name || '—'}</div>
                                </div>
                              </div>
                            </td>
                            <td className="col-extra">{inv.tenant?.company_name || '—'}</td>
                            <td className="col-extra">{inv.plan?.name || '—'}</td>
                            <td className="col-extra">{GATEWAY_LABEL[inv.gateway] || inv.gateway}</td>
                            <td className="num strong">{inr(inv.amount)}</td>
                            <td className="col-extra"><span className={`pill ${STATUS_PILL[inv.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{inv.status}</span></td>
                            <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{fmtDate(inv.paid_at)}</td>
                            <td className="col-extra">
                              <button type="button" className="btn xs icon-action" title="View / Print Invoice" onClick={() => setViewInvoice(inv)}>
                                <IcEye />
                              </button>
                            </td>
                          </tr>
                          {open && (
                            <tr className="row-detail"><td colSpan={8}><div className="row-detail-grid">
                              <div className="row-detail-item"><span>Plan</span><b>{inv.plan?.name || '—'}</b></div>
                              <div className="row-detail-item"><span>Gateway</span><b>{GATEWAY_LABEL[inv.gateway] || inv.gateway}</b></div>
                              <div className="row-detail-item"><span>Status</span><span className={`pill ${STATUS_PILL[inv.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{inv.status}</span></div>
                              <div className="row-detail-item"><span>Paid Date</span><b>{fmtDate(inv.paid_at)}</b></div>
                              <div className="row-detail-item span-2"><button type="button" className="btn xs primary" onClick={() => setViewInvoice(inv)}><IcEye /> View / Print Invoice</button></div>
                            </div></td></tr>
                          )}
                        </Fragment>
                      );
                    })}
                    {invoiceTbl.filteredCount === 0 && <tr><td colSpan={8}><div className="empty">No subscription invoices yet.</div></td></tr>}
                  </tbody>
                </table>
              </div>
              <TablePager table={invoiceTbl} />
            </div>
          )}

          {/* 5. Transaction History */}
          {tab === 'transactions' && data && (
            <div className="card">
              <div className="card-pad flex" style={{ gap: 8, flexWrap: 'wrap', borderBottom: '1px solid var(--border)' }}>
                <input
                  className="input sm"
                  style={{ flex: 1, minWidth: 200 }}
                  placeholder="Search invoice, company, reference…"
                  value={txSearch}
                  onChange={(e) => setTxSearch(e.target.value)}
                />
                <select className="input sm" style={{ width: 150 }} value={txGateway} onChange={(e) => setTxGateway(e.target.value)}>
                  <option value="all">All Gateways</option>
                  <option value="stripe">Stripe</option>
                  <option value="razorpay">Razorpay</option>
                  <option value="phonepe">PhonePe</option>
                  <option value="paytm">Paytm</option>
                  <option value="amazon_pay">Amazon Pay</option>
                  <option value="cashfree">Cashfree</option>
                  <option value="hdfc">HDFC SmartGateway</option>
                  <option value="icici">ICICI Eazypay</option>
                  <option value="bank_transfer">Bank Transfer</option>
                </select>
                <select className="input sm" style={{ width: 130 }} value={txStatus} onChange={(e) => setTxStatus(e.target.value)}>
                  <option value="all">All Status</option>
                  <option value="paid">Paid</option>
                  <option value="pending">Pending</option>
                  <option value="failed">Failed</option>
                </select>
              </div>
              <div className="table-wrap">
                <table className="tbl responsive-tbl">
                  <thead>
                    <tr>
                      <th>Txn / Invoice</th>
                      <th className="col-extra">Company</th>
                      <th className="col-extra">Gateway</th>
                      <th className="col-extra">Reference</th>
                      <th className="num">Amount</th>
                      <th className="col-extra">Status</th>
                      <th className="col-extra" style={{ whiteSpace: 'nowrap' }}>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {txTbl.rows.map((tx) => {
                      const open = txExp.isOpen(tx.id);
                      return (
                        <Fragment key={tx.id}>
                          <tr className={open ? 'row-expanded' : undefined}>
                            <td>
                              <div className="row-primary-cell">
                                <RowToggle open={open} onClick={() => txExp.toggle(tx.id)} label={tx.invoice_number} />
                                <div>
                                  <div className="mono strong">{tx.invoice_number}</div>
                                  <div className="muted" style={{ fontSize: 11 }}>{tx.tenant_name}</div>
                                </div>
                              </div>
                            </td>
                            <td className="col-extra">
                              <div>{tx.tenant_name}</div>
                              <div className="muted" style={{ fontSize: 11 }}>{tx.plan_name}</div>
                            </td>
                            <td className="col-extra"><span className="pill blue" style={{ fontSize: 10.5 }}>{GATEWAY_LABEL[tx.gateway] || tx.gateway}</span></td>
                            <td className="mono muted col-extra" style={{ fontSize: 11.5 }}>{tx.reference || '—'}</td>
                            <td className="num strong">{inr(tx.amount)}</td>
                            <td className="col-extra"><span className={`pill ${STATUS_PILL[tx.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{tx.status}</span></td>
                            <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(tx.created_at)}</td>
                          </tr>
                          {open && (
                            <tr className="row-detail"><td colSpan={7}><div className="row-detail-grid">
                              <div className="row-detail-item"><span>Plan</span><b>{tx.plan_name}</b></div>
                              <div className="row-detail-item"><span>Gateway</span><b>{GATEWAY_LABEL[tx.gateway] || tx.gateway}</b></div>
                              <div className="row-detail-item"><span>Reference</span><b className="mono">{tx.reference || '—'}</b></div>
                              <div className="row-detail-item"><span>Status</span><span className={`pill ${STATUS_PILL[tx.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{tx.status}</span></div>
                              <div className="row-detail-item span-2"><span>Date</span><b>{fmtDateTime(tx.created_at)}</b></div>
                            </div></td></tr>
                          )}
                        </Fragment>
                      );
                    })}
                    {txTbl.filteredCount === 0 && <tr><td colSpan={7}><div className="empty">No matching transactions found.</div></td></tr>}
                  </tbody>
                </table>
              </div>
              <TablePager table={txTbl} />
            </div>
          )}

          {/* 6. All Payment Gateways */}
          {tab === 'gateways' && data && (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(290px, 100%), 1fr))', gap: 12 }}>
              {/* Stripe */}
              <div className="card card-pad">
                <div className="flex-between mb14">
                  <div className="flex" style={{ gap: 8, alignItems: 'center' }}>
                    <h3 className="card-title" style={{ margin: 0 }}>Stripe</h3>
                    <span className={`pill ${gateways.stripe_enabled ? 'green' : 'gray'}`} style={{ fontSize: 10 }}>{gateways.stripe_mode || 'test'}</span>
                  </div>
                  <label className="flex" style={{ gap: 6, cursor: 'pointer', fontSize: 12.5 }}>
                    <input type="checkbox" className="check" checked={!!gateways.stripe_enabled} onChange={(e) => setGateways({ ...gateways, stripe_enabled: e.target.checked })} /> Enabled
                  </label>
                </div>
                <div className="field"><label>Mode</label><select className="input" value={gateways.stripe_mode || 'test'} onChange={(e) => setGateways({ ...gateways, stripe_mode: e.target.value })}><option value="test">Test</option><option value="live">Live</option></select></div>
                <div className="field"><label>Publishable Key</label><input className="input" value={gateways.stripe_key || ''} onChange={(e) => setGateways({ ...gateways, stripe_key: e.target.value })} placeholder="pk_live_…" /></div>
                <div className="field"><label>Secret Key</label><input className="input" type="password" value={gateways.stripe_secret || ''} onChange={(e) => setGateways({ ...gateways, stripe_secret: e.target.value })} placeholder="sk_live_…" /></div>
                <div className="field"><label>Webhook Secret</label><input className="input" type="password" value={gateways.stripe_webhook_secret || ''} onChange={(e) => setGateways({ ...gateways, stripe_webhook_secret: e.target.value })} placeholder="whsec_…" /></div>
              </div>

              {/* Razorpay */}
              <div className="card card-pad">
                <div className="flex-between mb14">
                  <div className="flex" style={{ gap: 8, alignItems: 'center' }}>
                    <h3 className="card-title" style={{ margin: 0 }}>Razorpay</h3>
                    <span className={`pill ${gateways.razorpay_enabled ? 'green' : 'gray'}`} style={{ fontSize: 10 }}>{gateways.razorpay_mode || 'test'}</span>
                  </div>
                  <label className="flex" style={{ gap: 6, cursor: 'pointer', fontSize: 12.5 }}>
                    <input type="checkbox" className="check" checked={!!gateways.razorpay_enabled} onChange={(e) => setGateways({ ...gateways, razorpay_enabled: e.target.checked })} /> Enabled
                  </label>
                </div>
                <div className="field"><label>Mode</label><select className="input" value={gateways.razorpay_mode || 'test'} onChange={(e) => setGateways({ ...gateways, razorpay_mode: e.target.value })}><option value="test">Test</option><option value="live">Live</option></select></div>
                <div className="field"><label>Key ID</label><input className="input" value={gateways.razorpay_key || ''} onChange={(e) => setGateways({ ...gateways, razorpay_key: e.target.value })} placeholder="rzp_live_…" /></div>
                <div className="field"><label>Key Secret</label><input className="input" type="password" value={gateways.razorpay_secret || ''} onChange={(e) => setGateways({ ...gateways, razorpay_secret: e.target.value })} placeholder="Secret" /></div>
                <div className="field"><label>Webhook Secret</label><input className="input" type="password" value={gateways.razorpay_webhook_secret || ''} onChange={(e) => setGateways({ ...gateways, razorpay_webhook_secret: e.target.value })} placeholder="Webhook secret" /></div>
              </div>

              {/* PhonePe */}
              <div className="card card-pad">
                <div className="flex-between mb14">
                  <div className="flex" style={{ gap: 8, alignItems: 'center' }}>
                    <h3 className="card-title" style={{ margin: 0 }}>PhonePe</h3>
                    <span className={`pill ${gateways.phonepe_enabled ? 'green' : 'gray'}`} style={{ fontSize: 10 }}>{gateways.phonepe_env || 'UAT'}</span>
                  </div>
                  <label className="flex" style={{ gap: 6, cursor: 'pointer', fontSize: 12.5 }}>
                    <input type="checkbox" className="check" checked={!!gateways.phonepe_enabled} onChange={(e) => setGateways({ ...gateways, phonepe_enabled: e.target.checked })} /> Enabled
                  </label>
                </div>
                <div className="field"><label>Environment</label><select className="input" value={gateways.phonepe_env || 'UAT'} onChange={(e) => setGateways({ ...gateways, phonepe_env: e.target.value })}><option value="UAT">UAT (Sandbox)</option><option value="PROD">PROD (Live)</option></select></div>
                <div className="field"><label>Merchant ID</label><input className="input" value={gateways.phonepe_merchant_id || ''} onChange={(e) => setGateways({ ...gateways, phonepe_merchant_id: e.target.value })} placeholder="MERCHANTUAT" /></div>
                <div className="field"><label>Salt Key</label><input className="input" type="password" value={gateways.phonepe_salt_key || ''} onChange={(e) => setGateways({ ...gateways, phonepe_salt_key: e.target.value })} placeholder="Salt key" /></div>
                <div className="field"><label>Salt Index</label><input className="input" value={gateways.phonepe_salt_index || '1'} onChange={(e) => setGateways({ ...gateways, phonepe_salt_index: e.target.value })} placeholder="1" /></div>
              </div>

              {/* Paytm */}
              <div className="card card-pad">
                <div className="flex-between mb14">
                  <div className="flex" style={{ gap: 8, alignItems: 'center' }}>
                    <h3 className="card-title" style={{ margin: 0 }}>Paytm</h3>
                    <span className={`pill ${gateways.paytm_enabled ? 'green' : 'gray'}`} style={{ fontSize: 10 }}>{gateways.paytm_env || 'STAGING'}</span>
                  </div>
                  <label className="flex" style={{ gap: 6, cursor: 'pointer', fontSize: 12.5 }}>
                    <input type="checkbox" className="check" checked={!!gateways.paytm_enabled} onChange={(e) => setGateways({ ...gateways, paytm_enabled: e.target.checked })} /> Enabled
                  </label>
                </div>
                <div className="field"><label>Environment</label><select className="input" value={gateways.paytm_env || 'STAGING'} onChange={(e) => setGateways({ ...gateways, paytm_env: e.target.value })}><option value="STAGING">STAGING (Test)</option><option value="PROD">PROD (Live)</option></select></div>
                <div className="field"><label>Merchant ID (MID)</label><input className="input" value={gateways.paytm_merchant_id || ''} onChange={(e) => setGateways({ ...gateways, paytm_merchant_id: e.target.value })} placeholder="MID" /></div>
                <div className="field"><label>Merchant Key</label><input className="input" type="password" value={gateways.paytm_merchant_key || ''} onChange={(e) => setGateways({ ...gateways, paytm_merchant_key: e.target.value })} placeholder="Merchant key" /></div>
                <div className="field"><label>Website</label><input className="input" value={gateways.paytm_website || 'WEBSTAGING'} onChange={(e) => setGateways({ ...gateways, paytm_website: e.target.value })} placeholder="WEBSTAGING / DEFAULT" /></div>
              </div>

              {/* Amazon Pay */}
              <div className="card card-pad">
                <div className="flex-between mb14">
                  <div className="flex" style={{ gap: 8, alignItems: 'center' }}>
                    <h3 className="card-title" style={{ margin: 0 }}>Amazon Pay</h3>
                    <span className={`pill ${gateways.amazon_pay_enabled ? 'green' : 'gray'}`} style={{ fontSize: 10 }}>{gateways.amazon_pay_mode || 'sandbox'}</span>
                  </div>
                  <label className="flex" style={{ gap: 6, cursor: 'pointer', fontSize: 12.5 }}>
                    <input type="checkbox" className="check" checked={!!gateways.amazon_pay_enabled} onChange={(e) => setGateways({ ...gateways, amazon_pay_enabled: e.target.checked })} /> Enabled
                  </label>
                </div>
                <div className="field"><label>Mode</label><select className="input" value={gateways.amazon_pay_mode || 'sandbox'} onChange={(e) => setGateways({ ...gateways, amazon_pay_mode: e.target.value })}><option value="sandbox">Sandbox</option><option value="live">Live</option></select></div>
                <div className="field"><label>Merchant ID</label><input className="input" value={gateways.amazon_pay_merchant_id || ''} onChange={(e) => setGateways({ ...gateways, amazon_pay_merchant_id: e.target.value })} placeholder="Merchant ID" /></div>
                <div className="field"><label>Access Key</label><input className="input" value={gateways.amazon_pay_access_key || ''} onChange={(e) => setGateways({ ...gateways, amazon_pay_access_key: e.target.value })} placeholder="Access key" /></div>
                <div className="field"><label>Secret Key</label><input className="input" type="password" value={gateways.amazon_pay_secret_key || ''} onChange={(e) => setGateways({ ...gateways, amazon_pay_secret_key: e.target.value })} placeholder="Secret key" /></div>
              </div>

              {/* Cashfree */}
              <div className="card card-pad">
                <div className="flex-between mb14">
                  <div className="flex" style={{ gap: 8, alignItems: 'center' }}>
                    <h3 className="card-title" style={{ margin: 0 }}>Cashfree</h3>
                    <span className={`pill ${gateways.cashfree_enabled ? 'green' : 'gray'}`} style={{ fontSize: 10 }}>{gateways.cashfree_env || 'TEST'}</span>
                  </div>
                  <label className="flex" style={{ gap: 6, cursor: 'pointer', fontSize: 12.5 }}>
                    <input type="checkbox" className="check" checked={!!gateways.cashfree_enabled} onChange={(e) => setGateways({ ...gateways, cashfree_enabled: e.target.checked })} /> Enabled
                  </label>
                </div>
                <div className="field"><label>Environment</label><select className="input" value={gateways.cashfree_env || 'TEST'} onChange={(e) => setGateways({ ...gateways, cashfree_env: e.target.value })}><option value="TEST">TEST (Sandbox)</option><option value="PROD">PROD (Live)</option></select></div>
                <div className="field"><label>App ID</label><input className="input" value={gateways.cashfree_app_id || ''} onChange={(e) => setGateways({ ...gateways, cashfree_app_id: e.target.value })} placeholder="App ID" /></div>
                <div className="field"><label>Secret Key</label><input className="input" type="password" value={gateways.cashfree_secret_key || ''} onChange={(e) => setGateways({ ...gateways, cashfree_secret_key: e.target.value })} placeholder="Secret key" /></div>
              </div>

              {/* HDFC SmartGateway */}
              <div className="card card-pad">
                <div className="flex-between mb14">
                  <div className="flex" style={{ gap: 8, alignItems: 'center' }}>
                    <h3 className="card-title" style={{ margin: 0 }}>HDFC SmartGateway</h3>
                    <span className={`pill ${gateways.hdfc_enabled ? 'green' : 'gray'}`} style={{ fontSize: 10 }}>{gateways.hdfc_env || 'UAT'}</span>
                  </div>
                  <label className="flex" style={{ gap: 6, cursor: 'pointer', fontSize: 12.5 }}>
                    <input type="checkbox" className="check" checked={!!gateways.hdfc_enabled} onChange={(e) => setGateways({ ...gateways, hdfc_enabled: e.target.checked })} /> Enabled
                  </label>
                </div>
                <div className="field"><label>Environment</label><select className="input" value={gateways.hdfc_env || 'UAT'} onChange={(e) => setGateways({ ...gateways, hdfc_env: e.target.value })}><option value="UAT">UAT (Test)</option><option value="PROD">PROD (Live)</option></select></div>
                <div className="field"><label>Merchant ID</label><input className="input" value={gateways.hdfc_merchant_id || ''} onChange={(e) => setGateways({ ...gateways, hdfc_merchant_id: e.target.value })} placeholder="Merchant ID" /></div>
                <div className="field"><label>API Key</label><input className="input" type="password" value={gateways.hdfc_api_key || ''} onChange={(e) => setGateways({ ...gateways, hdfc_api_key: e.target.value })} placeholder="API key" /></div>
                <div className="field"><label>Response Key</label><input className="input" type="password" value={gateways.hdfc_response_key || ''} onChange={(e) => setGateways({ ...gateways, hdfc_response_key: e.target.value })} placeholder="Response key" /></div>
              </div>

              {/* ICICI Eazypay */}
              <div className="card card-pad">
                <div className="flex-between mb14">
                  <div className="flex" style={{ gap: 8, alignItems: 'center' }}>
                    <h3 className="card-title" style={{ margin: 0 }}>ICICI Eazypay</h3>
                    <span className={`pill ${gateways.icici_enabled ? 'green' : 'gray'}`} style={{ fontSize: 10 }}>{gateways.icici_env || 'UAT'}</span>
                  </div>
                  <label className="flex" style={{ gap: 6, cursor: 'pointer', fontSize: 12.5 }}>
                    <input type="checkbox" className="check" checked={!!gateways.icici_enabled} onChange={(e) => setGateways({ ...gateways, icici_enabled: e.target.checked })} /> Enabled
                  </label>
                </div>
                <div className="field"><label>Environment</label><select className="input" value={gateways.icici_env || 'UAT'} onChange={(e) => setGateways({ ...gateways, icici_env: e.target.value })}><option value="UAT">UAT (Test)</option><option value="PROD">PROD (Live)</option></select></div>
                <div className="field"><label>Merchant ID</label><input className="input" value={gateways.icici_merchant_id || ''} onChange={(e) => setGateways({ ...gateways, icici_merchant_id: e.target.value })} placeholder="Merchant ID" /></div>
                <div className="field"><label>Sub Merchant ID</label><input className="input" value={gateways.icici_sub_merchant_id || ''} onChange={(e) => setGateways({ ...gateways, icici_sub_merchant_id: e.target.value })} placeholder="Sub merchant ID" /></div>
                <div className="field"><label>AES Key</label><input className="input" type="password" value={gateways.icici_aes_key || ''} onChange={(e) => setGateways({ ...gateways, icici_aes_key: e.target.value })} placeholder="AES encryption key" /></div>
              </div>

              {/* Bank Transfer / UPI */}
              <div className="card card-pad" style={{ gridColumn: '1 / -1' }}>
                <div className="flex-between mb14">
                  <h3 className="card-title" style={{ margin: 0 }}>Bank Transfer / UPI</h3>
                  <label className="flex" style={{ gap: 6, cursor: 'pointer', fontSize: 12.5 }}>
                    <input type="checkbox" className="check" checked={!!gateways.bank_transfer_enabled} onChange={(e) => setGateways({ ...gateways, bank_transfer_enabled: e.target.checked })} /> Enabled
                  </label>
                </div>
                <div className="field"><label>Bank / Account / UPI Details</label><textarea className="input" rows={3} value={gateways.bank_details || ''} onChange={(e) => setGateways({ ...gateways, bank_details: e.target.value })} placeholder="Account name, bank, account number, IFSC, UPI ID…" /></div>
                <div className="flex" style={{ justifyContent: 'flex-end', marginTop: 10 }}>
                  <button type="button" className="btn primary" disabled={busy} onClick={saveGateways}>{busy ? <span className="spinner" /> : 'Save All Gateway Settings'}</button>
                </div>
              </div>
            </div>
          )}

          {/* 7. SaaS Activity History */}
          {tab === 'history' && data && (
            <div className="card">
              <TableToolbar table={historyTbl} placeholder="Search action, description, user…" />
              <div className="table-wrap">
                <table className="tbl responsive-tbl">
                  <thead>
                    <tr>
                      <th>Action</th>
                      <th className="col-extra">Description</th>
                      <th className="col-extra">By</th>
                      <th className="num" style={{ whiteSpace: 'nowrap' }}>Date &amp; Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {historyTbl.rows.map((h) => {
                      const open = historyExp.isOpen(h.id);
                      return (
                        <Fragment key={h.id}>
                          <tr className={open ? 'row-expanded' : undefined}>
                            <td>
                              <div className="row-primary-cell">
                                <RowToggle open={open} onClick={() => historyExp.toggle(h.id)} label={h.action} />
                                <div>
                                  <span className="pill blue mono" style={{ fontSize: 10.5 }}>{h.action}</span>
                                  <div className="muted" style={{ fontSize: 11.5, marginTop: 2 }}>{h.description}</div>
                                </div>
                              </div>
                            </td>
                            <td className="col-extra">{h.description}</td>
                            <td className="col-extra" style={{ whiteSpace: 'nowrap' }}>{h.user_name || 'System'}</td>
                            <td className="num" style={{ whiteSpace: 'nowrap' }}>{fmtDateTime(h.created_at)}</td>
                          </tr>
                          {open && (
                            <tr className="row-detail"><td colSpan={4}><div className="row-detail-grid">
                              <div className="row-detail-item span-2"><span>Description</span><b>{h.description}</b></div>
                              <div className="row-detail-item"><span>By</span><b>{h.user_name || 'System'}</b></div>
                              <div className="row-detail-item"><span>Date &amp; Time</span><b>{fmtDateTime(h.created_at)}</b></div>
                            </div></td></tr>
                          )}
                        </Fragment>
                      );
                    })}
                    {historyTbl.filteredCount === 0 && <tr><td colSpan={4}><div className="empty">No SaaS activity recorded yet.</div></td></tr>}
                  </tbody>
                </table>
              </div>
              <TablePager table={historyTbl} />
            </div>
          )}
        </div>
      </div>

      {/* Company Data Viewer Modal — Super Admin drills into any company's records */}
      {companyData && (
        <Modal
          title={`${companyData.tenant?.company_name || 'Company'} — Company Data`}
          size="lg"
          onClose={() => setCompanyData(null)}
          footer={<button type="button" className="btn" onClick={() => setCompanyData(null)}>Close</button>}
        >
          {companyLoading || !companyData.summary ? (
            <div style={{ padding: 36, textAlign: 'center' }}><span className="spinner" /> Loading company data…</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="saas-kpi-strip">
                <div className="stat blue" style={{ padding: '8px 10px' }}><div className="lbl">Users</div><div className="val" style={{ fontSize: 17 }}>{companyData.summary.users}</div></div>
                <div className="stat" style={{ padding: '8px 10px' }}><div className="lbl">Projects</div><div className="val" style={{ fontSize: 17 }}>{companyData.summary.projects}</div><div className="sub">{companyData.summary.towers} towers</div></div>
                <div className="stat amber" style={{ padding: '8px 10px' }}><div className="lbl">WO / PO</div><div className="val" style={{ fontSize: 17 }}>{companyData.summary.work_orders} / {companyData.summary.purchase_orders}</div></div>
                <div className="stat" style={{ padding: '8px 10px' }}><div className="lbl">Bills</div><div className="val" style={{ fontSize: 17 }}>{companyData.summary.bills}</div></div>
                <div className="stat green saas-kpi-last" style={{ padding: '8px 10px' }}><div className="lbl">Paid</div><div className="val" style={{ fontSize: 17 }}>{inr(companyData.summary.total_paid)}</div></div>
              </div>

              <div className="tabs">
                <button className={companyDataTab === 'users' ? 'on' : ''} onClick={() => setCompanyDataTab('users')}>Users ({companyData.users?.length || 0})</button>
                <button className={companyDataTab === 'projects' ? 'on' : ''} onClick={() => setCompanyDataTab('projects')}>Projects ({companyData.projects?.length || 0})</button>
                <button className={companyDataTab === 'parties' ? 'on' : ''} onClick={() => setCompanyDataTab('parties')}>Clients &amp; Vendors ({(companyData.clients?.length || 0) + (companyData.vendors?.length || 0)})</button>
                <button className={companyDataTab === 'orders' ? 'on' : ''} onClick={() => setCompanyDataTab('orders')}>WO / PO ({(companyData.work_orders?.length || 0) + (companyData.purchase_orders?.length || 0)})</button>
                <button className={companyDataTab === 'bills' ? 'on' : ''} onClick={() => setCompanyDataTab('bills')}>Bills ({companyData.bills?.length || 0})</button>
                <button className={companyDataTab === 'invoices' ? 'on' : ''} onClick={() => setCompanyDataTab('invoices')}>SaaS Invoices ({companyData.invoices?.length || 0})</button>
              </div>

              <div className="table-wrap" style={{ maxHeight: 360, overflowY: 'auto' }}>
                {companyDataTab === 'users' && (
                  <table className="tbl">
                    <thead><tr><th>Name</th><th>Email / Username</th><th>Role</th><th>Status</th></tr></thead>
                    <tbody>
                      {(companyData.users || []).map((u) => (
                        <tr key={u.id}>
                          <td className="strong">{u.name}</td>
                          <td className="muted" style={{ fontSize: 12 }}>{u.email || u.username || '—'}</td>
                          <td><span className="pill blue" style={{ fontSize: 10.5 }}>{u.role?.name || u.user_type}</span></td>
                          <td><span className={`pill ${u.is_active ? 'green' : 'red'}`} style={{ fontSize: 10 }}>{u.is_active ? 'Active' : 'Inactive'}</span></td>
                        </tr>
                      ))}
                      {!companyData.users?.length && <tr><td colSpan={4}><div className="empty">No users yet.</div></td></tr>}
                    </tbody>
                  </table>
                )}

                {companyDataTab === 'projects' && (
                  <table className="tbl">
                    <thead><tr><th>Project</th><th>Code</th><th>Client</th><th>Status</th></tr></thead>
                    <tbody>
                      {(companyData.projects || []).map((p) => (
                        <tr key={p.id}>
                          <td className="strong">{p.name}</td>
                          <td className="mono muted">{p.short_code || '—'}</td>
                          <td>{p.client?.name || '—'}</td>
                          <td><span className={`pill ${p.is_active ? 'green' : 'gray'}`} style={{ fontSize: 10 }}>{p.is_active ? 'Active' : 'Inactive'}</span></td>
                        </tr>
                      ))}
                      {!companyData.projects?.length && <tr><td colSpan={4}><div className="empty">No projects yet.</div></td></tr>}
                    </tbody>
                  </table>
                )}

                {companyDataTab === 'parties' && (
                  <table className="tbl">
                    <thead><tr><th>Type</th><th>Name</th><th>Email / Phone</th><th>GSTIN</th></tr></thead>
                    <tbody>
                      {(companyData.clients || []).map((c) => (
                        <tr key={`c-${c.id}`}><td><span className="pill blue" style={{ fontSize: 10 }}>Client</span></td><td className="strong">{c.name}</td><td className="muted" style={{ fontSize: 12 }}>{c.email || c.phone || '—'}</td><td className="mono">{c.gstin || '—'}</td></tr>
                      ))}
                      {(companyData.vendors || []).map((v) => (
                        <tr key={`v-${v.id}`}><td><span className="pill amber" style={{ fontSize: 10 }}>Vendor</span></td><td className="strong">{v.name}</td><td className="muted" style={{ fontSize: 12 }}>{v.email || v.phone || '—'}</td><td className="mono">{v.gstin || '—'}</td></tr>
                      ))}
                      {!companyData.clients?.length && !companyData.vendors?.length && <tr><td colSpan={4}><div className="empty">No clients or vendors yet.</div></td></tr>}
                    </tbody>
                  </table>
                )}

                {companyDataTab === 'orders' && (
                  <table className="tbl">
                    <thead><tr><th>Type</th><th>Order No.</th><th>Vendor</th><th className="num">Amount</th><th>Status</th></tr></thead>
                    <tbody>
                      {(companyData.work_orders || []).map((w) => (
                        <tr key={`wo-${w.id}`}><td><span className="pill blue" style={{ fontSize: 10 }}>WO</span></td><td className="mono strong">{w.order_number}</td><td>{w.vendor?.name || '—'}</td><td className="num">{inr(w.total_amount)}</td><td><span className="pill gray" style={{ fontSize: 10, textTransform: 'capitalize' }}>{w.status}</span></td></tr>
                      ))}
                      {(companyData.purchase_orders || []).map((p) => (
                        <tr key={`po-${p.id}`}><td><span className="pill green" style={{ fontSize: 10 }}>PO</span></td><td className="mono strong">{p.order_number}</td><td>{p.vendor?.name || '—'}</td><td className="num">{inr(p.total_amount)}</td><td><span className="pill gray" style={{ fontSize: 10, textTransform: 'capitalize' }}>{p.status}</span></td></tr>
                      ))}
                      {!companyData.work_orders?.length && !companyData.purchase_orders?.length && <tr><td colSpan={5}><div className="empty">No work orders or purchase orders yet.</div></td></tr>}
                    </tbody>
                  </table>
                )}

                {companyDataTab === 'bills' && (
                  <table className="tbl">
                    <thead><tr><th>Bill / Abstract</th><th>Vendor</th><th className="num">Net Payable</th><th className="num">Paid</th><th>Status</th></tr></thead>
                    <tbody>
                      {(companyData.bills || []).map((b) => (
                        <tr key={b.id}><td className="mono strong">{b.bill_number || b.abstract_number}</td><td>{b.vendor}</td><td className="num">{inr(b.net_payable)}</td><td className="num" style={{ color: b.paid_amount > 0 ? 'var(--green)' : undefined }}>{inr(b.paid_amount)}</td><td><span className="pill gray" style={{ fontSize: 10, textTransform: 'capitalize' }}>{String(b.status || '').replace(/_/g, ' ')}</span></td></tr>
                      ))}
                      {!companyData.bills?.length && <tr><td colSpan={5}><div className="empty">No bills yet.</div></td></tr>}
                    </tbody>
                  </table>
                )}

                {companyDataTab === 'invoices' && (
                  <table className="tbl">
                    <thead><tr><th>Invoice No.</th><th>Plan</th><th>Gateway</th><th className="num">Amount</th><th>Status</th></tr></thead>
                    <tbody>
                      {(companyData.invoices || []).map((inv) => (
                        <tr key={inv.id}><td className="mono strong">{inv.invoice_number}</td><td>{inv.plan?.name || '—'}</td><td>{GATEWAY_LABEL[inv.gateway] || inv.gateway}</td><td className="num strong">{inr(inv.amount)}</td><td><span className={`pill ${STATUS_PILL[inv.status] || 'gray'}`} style={{ fontSize: 10, textTransform: 'capitalize' }}>{inv.status}</span></td></tr>
                      ))}
                      {!companyData.invoices?.length && <tr><td colSpan={5}><div className="empty">No SaaS invoices yet.</div></td></tr>}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          )}
        </Modal>
      )}

      {/* View / Print Invoice Modal */}
      {viewInvoice && (
        <Modal
          title={`Invoice ${viewInvoice.invoice_number}`}
          onClose={() => setViewInvoice(null)}
          footer={(
            <>
              <button type="button" className="btn" onClick={() => setViewInvoice(null)}>Close</button>
              <button type="button" className="btn primary" onClick={() => window.print()}><IcDownload /> Print / PDF</button>
            </>
          )}
        >
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="flex-between" style={{ borderBottom: '1px solid var(--border)', paddingBottom: 10 }}>
              <div>
                <div className="strong" style={{ fontSize: 16 }}>{viewInvoice.tenant?.company_name || '—'}</div>
                <div className="muted" style={{ fontSize: 12 }}>Plan: {viewInvoice.plan?.name || '—'}</div>
              </div>
              <span className={`pill ${STATUS_PILL[viewInvoice.status] || 'gray'}`} style={{ textTransform: 'capitalize' }}>{viewInvoice.status}</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 13 }}>
              <div><span className="muted">Invoice No:</span><div className="mono strong">{viewInvoice.invoice_number}</div></div>
              <div><span className="muted">Gateway:</span><div className="strong">{GATEWAY_LABEL[viewInvoice.gateway] || viewInvoice.gateway}</div></div>
              <div><span className="muted">Reference:</span><div className="mono">{viewInvoice.reference || '—'}</div></div>
              <div><span className="muted">Paid Date:</span><div>{fmtDate(viewInvoice.paid_at)}</div></div>
            </div>
            <div style={{ borderTop: '1px solid var(--border)', paddingTop: 12, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="muted strong">Total Amount</span>
              <span className="strong" style={{ fontSize: 22, color: 'var(--green)' }}>{inr(viewInvoice.amount)}</span>
            </div>
          </div>
        </Modal>
      )}

      {/* Company Modal */}
      {tenantModal && (
        <Modal
          title={tenantModal.id ? `Edit Company — ${tenantModal.company_name}` : 'New Company / Workspace'}
          size="lg"
          onClose={() => setTenantModal(null)}
          footer={<><button className="btn" onClick={() => setTenantModal(null)}>Cancel</button><button className="btn primary" disabled={busy} onClick={saveTenant}>{busy ? <span className="spinner" /> : 'Save Company'}</button></>}
        >
          <div className="form-grid">
            <div className="field span-2"><label>Company Name *</label><input className="input" value={tenantModal.company_name} onChange={(e) => setTenantModal({ ...tenantModal, company_name: e.target.value })} /></div>
            <div className="field span-2">
              <label>Company Logo (used on dashboard &amp; Top Sheet watermark)</label>
              <div className="flex" style={{ gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  className="input sm"
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/svg+xml"
                  style={{ flex: '1 1 200px' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setTenantModal((prev) => ({
                      ...prev,
                      logoFile: file,
                      logoPreview: file ? URL.createObjectURL(file) : null,
                    }));
                  }}
                />
                {(tenantModal.logoPreview || tenantModal.logo_url) && (
                  <img
                    src={tenantModal.logoPreview || tenantModal.logo_url}
                    alt="Company logo preview"
                    style={{ height: 42, maxWidth: 140, objectFit: 'contain', background: '#fff', padding: 4, borderRadius: 6, border: '1px solid var(--border)' }}
                  />
                )}
              </div>
            </div>
            <div className="field"><label>Owner Name</label><input className="input" value={tenantModal.owner_name || ''} onChange={(e) => setTenantModal({ ...tenantModal, owner_name: e.target.value })} /></div>
            <div className="field"><label>Owner Email (Login Username)</label><input className="input" type="email" value={tenantModal.owner_email || ''} onChange={(e) => setTenantModal({ ...tenantModal, owner_email: e.target.value })} placeholder="owner@company.com" /></div>
            <div className="field"><label>{tenantModal.id ? 'Reset Login Password (optional)' : 'Login Password'}</label><input className="input" type="password" value={tenantModal.owner_password || ''} onChange={(e) => setTenantModal({ ...tenantModal, owner_password: e.target.value })} placeholder={tenantModal.id ? 'Leave blank to keep current' : 'Min 6 characters'} /></div>
            <div className="field"><label>Phone</label><input className="input" value={tenantModal.phone || ''} onChange={(e) => setTenantModal({ ...tenantModal, phone: e.target.value })} /></div>
            <div className="field"><label>Custom Domain</label><input className="input" value={tenantModal.custom_domain || ''} placeholder="crm.company.com" onChange={(e) => setTenantModal({ ...tenantModal, custom_domain: e.target.value })} /></div>
            <div className="field"><label>Subscription Plan</label>
              <select className="input" value={tenantModal.plan_id || ''} onChange={(e) => setTenantModal({ ...tenantModal, plan_id: e.target.value })}>
                <option value="">— No plan —</option>
                {plans.map((p) => <option key={p.id} value={p.id}>{p.name} ({inr(p.monthly_price)}/mo)</option>)}
              </select>
            </div>
            <div className="field"><label>Billing Cycle</label>
              <select className="input" value={tenantModal.billing_cycle || 'monthly'} onChange={(e) => setTenantModal({ ...tenantModal, billing_cycle: e.target.value })}>
                <option value="monthly">Monthly</option><option value="yearly">Yearly</option>
              </select>
            </div>
            <div className="field"><label>Status</label>
              <select className="input" value={tenantModal.status || 'trial'} onChange={(e) => setTenantModal({ ...tenantModal, status: e.target.value })}>
                <option value="trial">Trial</option><option value="active">Active</option><option value="suspended">Suspended</option>
              </select>
            </div>
            <div className="field"><label>Renewal / Trial End Date</label><input className="input" type="date" value={(tenantModal.status === 'trial' ? tenantModal.trial_ends_at : tenantModal.renewal_date || '').slice(0, 10)} onChange={(e) => setTenantModal(tenantModal.status === 'trial' ? { ...tenantModal, trial_ends_at: e.target.value } : { ...tenantModal, renewal_date: e.target.value })} /></div>
          </div>

          <div className="divider" />
          <div className="muted" style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', marginBottom: 8 }}>Per-Company Module Overrides</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(180px, 100%), 1fr))', gap: 8 }}>
            {modules.filter((m) => !m.locked).map((m) => {
              const ov = tenantModal.modules_override?.[m.key];
              const val = ov === true ? 'on' : ov === false ? 'off' : 'plan';
              return (
                <div key={m.key} className="flex-between" style={{ border: '1px solid var(--border)', borderRadius: 8, padding: '6px 10px' }}>
                  <span style={{ fontSize: 12.5 }}>{m.label}</span>
                  <select className="input sm" style={{ width: 92 }} value={val} onChange={(e) => setTenantModOverride(m.key, e.target.value)}>
                    <option value="plan">By Plan</option>
                    <option value="on">Force On</option>
                    <option value="off">Force Off</option>
                  </select>
                </div>
              );
            })}
          </div>
        </Modal>
      )}

      {/* Plan Modal */}
      {planModal && (
        <Modal
          title={planModal.id ? `Edit Plan — ${planModal.name}` : 'New Plan / Add-on'}
          size="lg"
          onClose={() => setPlanModal(null)}
          footer={<><button className="btn" onClick={() => setPlanModal(null)}>Cancel</button><button className="btn primary" disabled={busy} onClick={savePlan}>{busy ? <span className="spinner" /> : 'Save Plan'}</button></>}
        >
          <div className="form-grid">
            <div className="field"><label>Plan Name *</label><input className="input" value={planModal.name} onChange={(e) => setPlanModal({ ...planModal, name: e.target.value })} /></div>
            <div className="field"><label>Description</label><input className="input" value={planModal.description || ''} onChange={(e) => setPlanModal({ ...planModal, description: e.target.value })} /></div>
            <div className="field"><label>Monthly Price (₹) *</label><input className="input" type="number" min="0" value={planModal.monthly_price} onChange={(e) => setPlanModal({ ...planModal, monthly_price: Number(e.target.value) })} /></div>
            <div className="field"><label>Yearly Price (₹) *</label><input className="input" type="number" min="0" value={planModal.yearly_price} onChange={(e) => setPlanModal({ ...planModal, yearly_price: Number(e.target.value) })} /></div>
            <div className="field"><label>Trial Days</label><input className="input" type="number" min="0" value={planModal.trial_days} onChange={(e) => setPlanModal({ ...planModal, trial_days: Number(e.target.value) })} /></div>
            <div className="field"><label>Max Users</label><input className="input" type="number" min="1" value={planModal.max_users} onChange={(e) => setPlanModal({ ...planModal, max_users: Number(e.target.value) })} /></div>
            <div className="field"><label>Max Projects</label><input className="input" type="number" min="1" value={planModal.max_projects} onChange={(e) => setPlanModal({ ...planModal, max_projects: Number(e.target.value) })} /></div>
            <div className="field"><label>Max Storage (MB)</label><input className="input" type="number" min="100" value={planModal.max_storage_mb} onChange={(e) => setPlanModal({ ...planModal, max_storage_mb: Number(e.target.value) })} /></div>
          </div>
          <div className="divider" />
          <div className="muted" style={{ fontSize: 11, fontWeight: 700, textTransform: 'uppercase', marginBottom: 8 }}>Included Modules</div>
          <div className="flex" style={{ gap: 6, flexWrap: 'wrap' }}>
            {modules.map((m) => {
              const on = (planModal.modules || []).includes(m.key);
              return <button key={m.key} type="button" className={`btn xs ${on ? 'primary' : ''}`} onClick={() => togglePlanModule(m.key)}>{on ? '✓ ' : ''}{m.label}</button>;
            })}
          </div>
        </Modal>
      )}

      {/* Coupon Modal */}
      {couponModal && (
        <Modal
          title="New Coupon"
          onClose={() => setCouponModal(null)}
          footer={<><button className="btn" onClick={() => setCouponModal(null)}>Cancel</button><button className="btn primary" disabled={busy} onClick={saveCoupon}>Create Coupon</button></>}
        >
          <div className="form-grid">
            <div className="field span-2"><label>Coupon Code *</label><input className="input mono" value={couponModal.code} onChange={(e) => setCouponModal({ ...couponModal, code: e.target.value.toUpperCase() })} placeholder="WELCOME20" /></div>
            <div className="field"><label>Type</label><select className="input" value={couponModal.discount_type} onChange={(e) => setCouponModal({ ...couponModal, discount_type: e.target.value })}><option value="percent">Percent (%)</option><option value="flat">Flat (₹)</option></select></div>
            <div className="field"><label>Value *</label><input className="input" type="number" min="0.01" value={couponModal.discount_value} onChange={(e) => setCouponModal({ ...couponModal, discount_value: Number(e.target.value) })} /></div>
            <div className="field"><label>Max Uses</label><input className="input" type="number" min="1" value={couponModal.max_uses} onChange={(e) => setCouponModal({ ...couponModal, max_uses: e.target.value })} placeholder="Unlimited" /></div>
            <div className="field"><label>Expires At</label><input className="input" type="date" value={couponModal.expires_at} onChange={(e) => setCouponModal({ ...couponModal, expires_at: e.target.value })} /></div>
          </div>
        </Modal>
      )}

      {/* Record Payment / Invoice Modal */}
      {invoiceModal && (
        <Modal
          title="Record Subscription Payment"
          onClose={() => setInvoiceModal(null)}
          footer={<><button className="btn" onClick={() => setInvoiceModal(null)}>Cancel</button><button className="btn green" disabled={busy} onClick={saveInvoice}>Save Invoice</button></>}
        >
          <div className="form-grid">
            <div className="field"><label>Company *</label><select className="input" value={invoiceModal.tenant_id} onChange={(e) => setInvoiceModal({ ...invoiceModal, tenant_id: e.target.value })}><option value="">Select company</option>{tenants.map((t) => <option key={t.id} value={t.id}>{t.company_name}</option>)}</select></div>
            <div className="field"><label>Plan</label><select className="input" value={invoiceModal.plan_id} onChange={(e) => setInvoiceModal({ ...invoiceModal, plan_id: e.target.value })}><option value="">Select plan</option>{plans.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>
            <div className="field"><label>Amount (₹) *</label><input className="input" type="number" min="0" value={invoiceModal.amount} onChange={(e) => setInvoiceModal({ ...invoiceModal, amount: e.target.value })} /></div>
            <div className="field"><label>Gateway</label><select className="input" value={invoiceModal.gateway} onChange={(e) => setInvoiceModal({ ...invoiceModal, gateway: e.target.value })}><option value="bank_transfer">Bank Transfer</option><option value="razorpay">Razorpay</option><option value="stripe">Stripe</option><option value="phonepe">PhonePe</option><option value="paytm">Paytm</option><option value="amazon_pay">Amazon Pay</option><option value="cashfree">Cashfree</option><option value="hdfc">HDFC SmartGateway</option><option value="icici">ICICI Eazypay</option></select></div>
            <div className="field"><label>Status</label><select className="input" value={invoiceModal.status} onChange={(e) => setInvoiceModal({ ...invoiceModal, status: e.target.value })}><option value="paid">Paid</option><option value="pending">Pending</option><option value="failed">Failed</option></select></div>
            <div className="field"><label>Reference / UTR / Txn ID</label><input className="input" value={invoiceModal.reference} onChange={(e) => setInvoiceModal({ ...invoiceModal, reference: e.target.value })} /></div>
          </div>
        </Modal>
      )}
    </AppShell>
  );
}
