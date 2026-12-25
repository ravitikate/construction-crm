'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import DetailsView from '@/components/DetailsView';
import AssignedMembersCard from '@/components/AssignedMembersCard';
import BudgetsPage from '@/modules/billing/pages/BudgetsPage';
import WorkOrdersPage from '@/modules/billing/pages/WorkOrdersPage';
import PurchaseOrdersPage from '@/modules/purchase/pages/PurchaseOrdersPage';
import BillsPage from '@/modules/billing/pages/BillsPage';
import AccountsQueuePage from '@/modules/billing/pages/AccountsQueuePage';
import ApprovalsPage from '@/modules/billing/pages/ApprovalsPage';
import {
  IcBill,
  IcBudget,
  IcCart,
  IcChart,
  IcCheckCircle,
  IcDoc,
  IcFlow,
  IcMenu,
  IcOrder,
  IcTree,
  IcX,
} from '@/components/Icons';
import { apiGet } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { useAuth, hasPerm } from '@/lib/auth';
import { moduleEnabled } from '@/modules/registry';

export default function SubprojectDetailsPage() {
  const { id } = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('overview');
  const [subnavOpen, setSubnavOpen] = useState(false);
  const canViewProject = user?.user_type !== 'vendor' && hasPerm(user, 'projects', 'view');
  const billingOn = moduleEnabled('billing', user);
  const purchaseOn = moduleEnabled('purchase', user);
  const settingsOn = moduleEnabled('settings', user);
  const canBudgets = billingOn && hasPerm(user, 'budgets', 'view');
  const canWorkOrders = billingOn && hasPerm(user, 'work_orders', 'view');
  const canPurchaseOrders = purchaseOn && hasPerm(user, 'purchase_orders', 'view');
  const canBills = billingOn && (hasPerm(user, 'bills', 'view') || hasPerm(user, 'tax_bills', 'view'));
  const canPayments = billingOn && (hasPerm(user, 'payments', 'view') || hasPerm(user, 'payments', 'accounts_queue'));
  const canApprovers = billingOn && hasPerm(user, 'approval_flows', 'view');
  const canWbs = settingsOn && (hasPerm(user, 'wbs', 'view') || hasPerm(user, 'masters', 'manage'));
  const projectDetailsUnavailableMessage = user?.user_type === 'vendor'
    ? 'Project details are not available to vendor accounts.'
    : "You don't have permission to view project details.";

  const load = useCallback(async () => {
    setError('');
    try { setData(await apiGet(`/subprojects/${id}/details`)); } catch (e) {
      setData(null);
      if (e?.status === 403) {
        toast(errMsg(e), 'err');
        router.replace('/projects');
        return;
      }
      setError(errMsg(e));
    }
  }, [id, router, toast]);

  useEffect(() => { load(); }, [load]);

  const openTab = (nextTab) => {
    setTab(nextTab);
    setSubnavOpen(false);
    if (nextTab === 'overview') load();
  };

  if (error) return (
    <AppShell title="Tower">
      <div className="card card-pad" role="alert" style={{ maxWidth: 620, margin: '30px auto', textAlign: 'center' }}>
        <h2>Tower details unavailable</h2>
        <p className="muted">{error}</p>
        <Link className="btn" href="/projects">Back to projects</Link>
      </div>
    </AppShell>
  );

  if (!data) return <AppShell title="Tower"><div style={{ padding: 40, textAlign: 'center' }}><span className="spinner" /> Loading…</div></AppShell>;

  const s = data.subproject;
  const p = s.project;
  const hasFinanceGroup = canBudgets || canWorkOrders || canPurchaseOrders || canBills || canPayments;
  const hasSetupGroup = canApprovers || canWbs;

  return (
    <AppShell title="Tower Details" crumbs={<><b>Home</b> • <Link className="hl-link" href="/projects">Projects</Link> • {canViewProject ? <Link className="hl-link" href={`/projects/${p?.id}`}>{p?.name}</Link> : <span title={projectDetailsUnavailableMessage} role="button" aria-disabled="true" onClick={() => toast(projectDetailsUnavailableMessage, 'err')} style={{ cursor: 'not-allowed' }}>{p?.name}</span>} • <b>{s.name}</b></>}>
      <div className="page-head">
        <div>
          <h1 className="flex" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span>{s.name}</span>
            {s.code ? <span className="pill gray mono">{s.code}</span> : null}
            <span className="pill green">Tower — Create &amp; Manage</span>
          </h1>
          <span className="sub">Tower of {canViewProject ? <Link className="hl-link" href={`/projects/${p?.id}`}>{p?.name}</Link> : <span role="button" aria-disabled="true" onClick={() => toast(projectDetailsUnavailableMessage, 'err')} style={{ cursor: 'not-allowed' }}>{p?.name}</span>}{s.location ? ` • ${s.location}` : ''}</span>
        </div>
        <div className="actions">
          {canViewProject
            ? <Link className="btn sm" href={`/projects/${p?.id}`}>← Project</Link>
            : <button className="btn sm" type="button" aria-disabled="true" title={projectDetailsUnavailableMessage} style={{ cursor: 'not-allowed' }} onClick={() => toast(projectDetailsUnavailableMessage, 'err')}>← Project</button>}
          <Link className="btn sm" href="/projects">All projects</Link>
        </div>
      </div>

      <div className="project-workspace">
        <button
          type="button"
          className="project-subnav-toggle"
          aria-expanded={subnavOpen}
          onClick={() => setSubnavOpen(true)}
        >
          <span className="toggle-left">
            <IcMenu />
            <span>{s.name} Menu</span>
          </span>
          <span className="toggle-current">
            {{
              overview: 'Tower Overview',
              budgets: 'Budgets',
              'work-orders': 'Work Orders',
              'purchase-orders': 'Purchase Orders',
              abstracts: 'Abstracts',
              bills: 'Bills',
              payments: 'Payments',
              approvers: 'Approvers',
            }[tab] || 'Tower Overview'}
          </span>
        </button>

        {subnavOpen && <div className="project-subnav-backdrop" onClick={() => setSubnavOpen(false)} />}

        <aside className={`project-subnav${subnavOpen ? ' open' : ''}`} aria-label="Tower sections">
          <div className="project-subnav-mobile-head">
            <strong>{s.name}</strong>
            <button type="button" className="close-btn" aria-label="Close menu" onClick={() => setSubnavOpen(false)}>
              <IcX />
            </button>
          </div>
          <div className="project-subnav-group">Tower</div>
          <button type="button" className={`project-subnav-item${tab === 'overview' ? ' on' : ''}`} onClick={() => openTab('overview')}>
            <IcChart />
            <span className="subnav-label">Tower Overview</span>
          </button>

          {hasFinanceGroup && (
            <>
              <div className="project-subnav-group">Create &amp; Manage</div>
              {canBudgets && (
                <button type="button" className={`project-subnav-item${tab === 'budgets' ? ' on' : ''}`} onClick={() => openTab('budgets')}>
                  <IcBudget />
                  <span className="subnav-label">Budgets</span>
                </button>
              )}
              {canWorkOrders && (
                <button type="button" className={`project-subnav-item${tab === 'work-orders' ? ' on' : ''}`} onClick={() => openTab('work-orders')}>
                  <IcOrder />
                  <span className="subnav-label">Work Orders</span>
                  <span className="subnav-count">{(data.work_orders || []).length}</span>
                </button>
              )}
              {canPurchaseOrders && (
                <button type="button" className={`project-subnav-item${tab === 'purchase-orders' ? ' on' : ''}`} onClick={() => openTab('purchase-orders')}>
                  <IcCart />
                  <span className="subnav-label">Purchase Orders</span>
                  <span className="subnav-count">{(data.purchase_orders || []).length}</span>
                </button>
              )}
              {canBills && (
                <button type="button" className={`project-subnav-item${tab === 'abstracts' ? ' on' : ''}`} onClick={() => openTab('abstracts')}>
                  <IcDoc />
                  <span className="subnav-label">Abstracts</span>
                  <span className="subnav-count">{(data.bills || []).length}</span>
                </button>
              )}
              {canBills && (
                <button type="button" className={`project-subnav-item${tab === 'bills' ? ' on' : ''}`} onClick={() => openTab('bills')}>
                  <IcBill />
                  <span className="subnav-label">Bills</span>
                </button>
              )}
              {canPayments && (
                <button type="button" className={`project-subnav-item${tab === 'payments' ? ' on' : ''}`} onClick={() => openTab('payments')}>
                  <IcCheckCircle />
                  <span className="subnav-label">Payments</span>
                </button>
              )}
            </>
          )}

          {hasSetupGroup && (
            <>
              <div className="project-subnav-group">Setup</div>
              {canApprovers && (
                <button type="button" className={`project-subnav-item${tab === 'approvers' ? ' on' : ''}`} onClick={() => openTab('approvers')}>
                  <IcFlow />
                  <span className="subnav-label">Approvers</span>
                </button>
              )}
              {canWbs && (
                <Link className="project-subnav-item" href="/settings/wbs?tab=wbs">
                  <IcTree />
                  <span className="subnav-label">Heads &amp; WBS</span>
                </Link>
              )}
            </>
          )}
        </aside>

        <section className="project-workspace-body">
          {tab === 'budgets' && canBudgets ? (
            <BudgetsPage embedded defaultProjectId={p?.id} defaultSubprojectId={s.id} />
          ) : tab === 'work-orders' && canWorkOrders ? (
            <WorkOrdersPage embedded defaultProjectId={p?.id} defaultSubprojectId={s.id} />
          ) : tab === 'purchase-orders' && canPurchaseOrders ? (
            <PurchaseOrdersPage embedded defaultProjectId={p?.id} defaultSubprojectId={s.id} />
          ) : tab === 'abstracts' && canBills ? (
            <BillsPage key="abstracts" embedded defaultProjectId={p?.id} defaultSubprojectId={s.id} defaultView="abstract" />
          ) : tab === 'bills' && canBills ? (
            <BillsPage key="bills" embedded defaultProjectId={p?.id} defaultSubprojectId={s.id} defaultView="bill" />
          ) : tab === 'payments' && canPayments ? (
            <AccountsQueuePage embedded defaultProjectId={p?.id} defaultSubprojectId={s.id} />
          ) : tab === 'approvers' && canApprovers ? (
            <ApprovalsPage embedded defaultProjectId={p?.id} defaultSubprojectId={s.id} />
          ) : (
            <>
              <AssignedMembersCard
                members={s.members || []}
                approvalLevels={s.approval_levels || []}
              />
              <DetailsView data={data} kind="subproject" />
            </>
          )}
        </section>
      </div>
    </AppShell>
  );
}
