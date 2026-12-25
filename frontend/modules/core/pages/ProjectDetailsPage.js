'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import DetailsView from '@/components/DetailsView';
import AssignedMembersCard from '@/components/AssignedMembersCard';
import AddSubprojectModal from '@/components/AddSubprojectModal';
import BudgetsPage from '@/modules/billing/pages/BudgetsPage';
import WorkOrdersPage from '@/modules/billing/pages/WorkOrdersPage';
import PurchaseOrdersPage from '@/modules/purchase/pages/PurchaseOrdersPage';
import BillsPage from '@/modules/billing/pages/BillsPage';
import AccountsQueuePage from '@/modules/billing/pages/AccountsQueuePage';
import ApprovalsPage from '@/modules/billing/pages/ApprovalsPage';
import {
  IcBill,
  IcBudget,
  IcBuilding,
  IcCart,
  IcChart,
  IcCheckCircle,
  IcChevron,
  IcDoc,
  IcEye,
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

export default function ProjectDetailsPage() {
  const { id } = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [towerData, setTowerData] = useState(null);
  const [towerLoading, setTowerLoading] = useState(false);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('overview');
  const [towersOpen, setTowersOpen] = useState(true);
  const [activeTowerId, setActiveTowerId] = useState(null);
  const [showAddTower, setShowAddTower] = useState(false);
  const [subnavOpen, setSubnavOpen] = useState(false);
  const canViewSubprojects = user?.user_type !== 'vendor' && hasPerm(user, 'subprojects', 'view');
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

  const load = useCallback(async () => {
    setError('');
    try { setData(await apiGet(`/projects/${id}/details`)); } catch (e) {
      setData(null);
      if (e?.status === 403) {
        toast(errMsg(e), 'err');
        router.replace('/projects');
        return;
      }
      setError(errMsg(e));
    }
  }, [id, router, toast]);

  const loadTower = useCallback(async (towerId) => {
    if (!towerId) { setTowerData(null); return; }
    setTowerLoading(true);
    try {
      setTowerData(await apiGet(`/subprojects/${towerId}/details`));
    } catch (e) {
      setTowerData(null);
      toast(errMsg(e), 'err');
    } finally {
      setTowerLoading(false);
    }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  const selectProjectSection = (nextTab) => {
    setActiveTowerId(null);
    setTowerData(null);
    setTab(nextTab);
    setSubnavOpen(false);
    if (nextTab === 'overview') load();
  };

  const selectTower = (towerId, nextTab = 'overview') => {
    setActiveTowerId(Number(towerId));
    setTab(nextTab);
    setTowersOpen(true);
    setSubnavOpen(false);
    loadTower(towerId);
  };

  const openTowerSection = (nextTab) => {
    setTab(nextTab);
    setSubnavOpen(false);
    if (nextTab === 'overview' && activeTowerId) loadTower(activeTowerId);
  };

  if (error) return (
    <AppShell title="Project">
      <div className="card card-pad" role="alert" style={{ maxWidth: 620, margin: '30px auto', textAlign: 'center' }}>
        <h2>Project details unavailable</h2>
        <p className="muted">{error}</p>
        <Link className="btn" href="/projects">Back to projects</Link>
      </div>
    </AppShell>
  );

  if (!data) return <AppShell title="Project"><div style={{ padding: 40, textAlign: 'center' }}><span className="spinner" /> Loading…</div></AppShell>;

  const p = data.project;
  const subs = p.subprojects || [];
  const activeTower = activeTowerId ? subs.find((s) => Number(s.id) === Number(activeTowerId)) : null;
  const isTowerMode = !!activeTower;
  const hasFinanceGroup = canBudgets || canWorkOrders || canPurchaseOrders || canBills || canPayments;
  const hasSetupGroup = (isTowerMode && canApprovers) || canWbs;

  const navClick = (nextTab) => (isTowerMode ? openTowerSection(nextTab) : selectProjectSection(nextTab));

  return (
    <AppShell
      title={isTowerMode ? activeTower.name : 'Project Details'}
      crumbs={
        <>
          <b>Home</b> • <Link className="hl-link" href="/projects">Projects</Link> •{' '}
          {isTowerMode ? (
            <>
              <button type="button" className="hl-link" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer', font: 'inherit' }} onClick={() => selectProjectSection('overview')}>{p.name}</button>
              {' '}• <b>{activeTower.name}</b>
            </>
          ) : <b>{p.name}</b>}
        </>
      }
    >
      <div className="page-head">
        <div>
          <h1 className="flex" style={{ gap: 8, flexWrap: 'wrap' }}>
            <span>{isTowerMode ? activeTower.name : p.name}</span>
            {isTowerMode
              ? (activeTower.code ? <span className="pill gray mono">{activeTower.code}</span> : null)
              : (p.short_code ? <span className="pill gray mono">{p.short_code}</span> : null)}
            <span className={`pill ${isTowerMode ? 'green' : 'blue'}`}>{isTowerMode ? 'Tower — Create & Manage' : 'Project Totals — View Only'}</span>
          </h1>
          <span className="sub">
            {isTowerMode
              ? `${p.name} • ${(activeTower.members || []).length} assigned member${(activeTower.members || []).length === 1 ? '' : 's'}`
              : `${p.location || 'No location'}${p.client ? ` • Client: ${p.client.name}` : ''} • ${subs.length} tower${subs.length !== 1 ? 's' : ''}`}
          </span>
        </div>
        <div className="actions">
          {isTowerMode ? (
            <>
              <button type="button" className="btn sm" onClick={() => selectProjectSection('subprojects')}>← All towers</button>
              {canViewSubprojects && <Link className="btn sm" href={`/subprojects/${activeTower.id}`}>Open tower page</Link>}
            </>
          ) : (
            <>
              {hasPerm(user, 'subprojects', 'create') && (
                <button type="button" className="btn sm primary" onClick={() => setShowAddTower(true)}>+ Subproject</button>
              )}
              <Link className="btn sm" href="/projects">← All projects</Link>
            </>
          )}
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
            <span>{isTowerMode ? `${activeTower.name} Menu` : 'Project Menu'}</span>
          </span>
          <span className="toggle-current">
            {{
              overview: isTowerMode ? 'Tower Overview' : 'Overview',
              subprojects: 'Towers',
              budgets: 'Budgets',
              'work-orders': 'Work Orders',
              'purchase-orders': 'Purchase Orders',
              abstracts: 'Abstracts',
              bills: 'Bills',
              payments: 'Payments',
              approvers: 'Approvers',
            }[tab] || 'Overview'}
          </span>
        </button>

        {subnavOpen && <div className="project-subnav-backdrop" onClick={() => setSubnavOpen(false)} />}

        <aside className={`project-subnav${subnavOpen ? ' open' : ''}`} aria-label="Project and tower navigation">
          <div className="project-subnav-mobile-head">
            <strong>{isTowerMode ? activeTower.name : p.name}</strong>
            <button type="button" className="close-btn" aria-label="Close menu" onClick={() => setSubnavOpen(false)}>
              <IcX />
            </button>
          </div>
          {isTowerMode && (
            <>
              <div className="project-subnav-active-tower">
                <div className="t-name">{activeTower.name}</div>
                <div className="t-meta">{p.name}{activeTower.code ? ` • ${activeTower.code}` : ''}</div>
                <button
                  type="button"
                  className="hl-link"
                  style={{ background: 'none', border: 0, padding: 0, marginTop: 6, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                  onClick={() => selectProjectSection('overview')}
                >
                  ← Project overview
                </button>
              </div>
              <button type="button" className={`project-subnav-item${tab === 'overview' ? ' on' : ''}`} onClick={() => openTowerSection('overview')}>
                <IcChart />
                <span className="subnav-label">Tower Overview</span>
              </button>
            </>
          )}

          {!isTowerMode && (
            <>
              <div className="project-subnav-group">Project</div>
              <button type="button" className={`project-subnav-item${tab === 'overview' ? ' on' : ''}`} onClick={() => selectProjectSection('overview')}>
                <IcChart />
                <span className="subnav-label">Overview</span>
              </button>
              <button
                type="button"
                className={`project-subnav-item${tab === 'subprojects' ? ' on' : ''}`}
                aria-expanded={towersOpen}
                onClick={() => {
                  setTowersOpen((open) => (tab === 'subprojects' ? !open : true));
                  selectProjectSection('subprojects');
                }}
              >
                <IcBuilding />
                <span className="subnav-label">Towers</span>
                <span className="subnav-count">{subs.length}</span>
                <IcChevron style={{ width: 13, height: 13, flex: '0 0 13px', transform: towersOpen ? 'rotate(90deg)' : 'none', transition: 'transform 0.15s ease' }} />
              </button>
              {towersOpen && subs.length > 0 && (
                <div className="project-subnav-children">
                  {subs.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      className={`project-subnav-child${Number(activeTowerId) === Number(s.id) ? ' on' : ''}`}
                      onClick={() => selectTower(s.id, 'overview')}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{s.name}</span>
                      <span className="muted" style={{ fontSize: 11 }}>{(s.members || []).length}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}

          {hasFinanceGroup && (
            <>
              <div className="project-subnav-group">{isTowerMode ? 'Create & Manage' : 'Totals (Read-only)'}</div>
              {canBudgets && (
                <button type="button" className={`project-subnav-item${tab === 'budgets' ? ' on' : ''}`} onClick={() => navClick('budgets')}>
                  <IcBudget />
                  <span className="subnav-label">Budgets</span>
                </button>
              )}
              {canWorkOrders && (
                <button type="button" className={`project-subnav-item${tab === 'work-orders' ? ' on' : ''}`} onClick={() => navClick('work-orders')}>
                  <IcOrder />
                  <span className="subnav-label">Work Orders</span>
                  {!isTowerMode && <span className="subnav-count">{(data.work_orders || []).length}</span>}
                </button>
              )}
              {canPurchaseOrders && (
                <button type="button" className={`project-subnav-item${tab === 'purchase-orders' ? ' on' : ''}`} onClick={() => navClick('purchase-orders')}>
                  <IcCart />
                  <span className="subnav-label">Purchase Orders</span>
                  {!isTowerMode && <span className="subnav-count">{(data.purchase_orders || []).length}</span>}
                </button>
              )}
              {canBills && (
                <button type="button" className={`project-subnav-item${tab === 'abstracts' ? ' on' : ''}`} onClick={() => navClick('abstracts')}>
                  <IcDoc />
                  <span className="subnav-label">Abstracts</span>
                  {!isTowerMode && <span className="subnav-count">{(data.bills || []).length}</span>}
                </button>
              )}
              {canBills && (
                <button type="button" className={`project-subnav-item${tab === 'bills' ? ' on' : ''}`} onClick={() => navClick('bills')}>
                  <IcBill />
                  <span className="subnav-label">Bills</span>
                </button>
              )}
              {canPayments && (
                <button type="button" className={`project-subnav-item${tab === 'payments' ? ' on' : ''}`} onClick={() => navClick('payments')}>
                  <IcCheckCircle />
                  <span className="subnav-label">Payments</span>
                </button>
              )}
            </>
          )}

          {hasSetupGroup && (
            <>
              <div className="project-subnav-group">Setup</div>
              {isTowerMode && canApprovers && (
                <button type="button" className={`project-subnav-item${tab === 'approvers' ? ' on' : ''}`} onClick={() => openTowerSection('approvers')}>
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
          {!isTowerMode && tab !== 'overview' && tab !== 'subprojects' && (
            <div className="project-scope-banner">
              <span>
                Showing combined totals for <b>{p.name}</b> (read-only). To create or edit, choose a tower.
              </span>
              {subs.length > 0 && (
                <button type="button" className="btn xs primary" onClick={() => selectProjectSection('subprojects')}>
                  Choose tower
                </button>
              )}
            </div>
          )}

          {isTowerMode && tab === 'overview' ? (
            towerLoading || !towerData ? (
              <div className="card card-pad" style={{ textAlign: 'center', padding: 40 }}><span className="spinner" /> Loading {activeTower.name}…</div>
            ) : (
              <>
                <AssignedMembersCard
                  members={towerData?.subproject?.members || activeTower.members || []}
                  approvalLevels={towerData?.subproject?.approval_levels || []}
                />
                <DetailsView data={towerData} kind="subproject" />
              </>
            )
          ) : !isTowerMode && tab === 'subprojects' ? (
            <div>
              {subs.length === 0 ? (
                <div className="card card-pad">
                  <div className="empty" style={{ display: 'grid', gap: 10, justifyItems: 'center' }}>
                    <span>No towers yet. Add a subproject / tower to start creating budgets, WOs, POs and bills.</span>
                    {hasPerm(user, 'subprojects', 'create') && (
                      <button type="button" className="btn sm primary" onClick={() => setShowAddTower(true)}>+ Add Tower</button>
                    )}
                  </div>
                </div>
              ) : (
                <div className="tower-grid">
                  {subs.map((s) => (
                    <div key={s.id} className="tower-card">
                      <div className="flex-between" style={{ gap: 8 }}>
                        <strong style={{ fontSize: 15.5 }}>{s.name}</strong>
                        <span className="pill gray mono">{s.code || '—'}</span>
                      </div>
                      <div style={{ fontSize: 12.5, minHeight: 26 }}>
                        {s.members?.length ? (
                          <div className="flex" style={{ gap: 5, flexWrap: 'wrap' }}>
                            {s.members.map((m) => <span key={m.id} className="pill blue">{m.name}</span>)}
                          </div>
                        ) : (
                          <span className="muted">No members assigned</span>
                        )}
                      </div>
                      <div className="flex" style={{ gap: 6, flexWrap: 'wrap', marginTop: 'auto' }}>
                        <button type="button" className="btn sm primary" onClick={() => selectTower(s.id, 'overview')}>Manage Tower</button>
                        {canBudgets && <button type="button" className="btn xs" onClick={() => selectTower(s.id, 'budgets')}>Budget</button>}
                        {canWorkOrders && <button type="button" className="btn xs" onClick={() => selectTower(s.id, 'work-orders')}>WO</button>}
                        {canPurchaseOrders && <button type="button" className="btn xs" onClick={() => selectTower(s.id, 'purchase-orders')}>PO</button>}
                        {canBills && <button type="button" className="btn xs" onClick={() => selectTower(s.id, 'bills')}>Bills</button>}
                        {canViewSubprojects && <Link className="btn xs icon-action" href={`/subprojects/${s.id}`} title="Open dedicated tower page" aria-label="Open dedicated tower page"><IcEye /></Link>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : tab === 'budgets' && canBudgets ? (
            <BudgetsPage
              key={`budgets-${activeTowerId || 'project'}`}
              embedded
              defaultProjectId={p.id}
              defaultSubprojectId={activeTowerId || ''}
              readOnly={!isTowerMode}
            />
          ) : tab === 'work-orders' && canWorkOrders ? (
            <WorkOrdersPage
              key={`wo-${activeTowerId || 'project'}`}
              embedded
              defaultProjectId={p.id}
              defaultSubprojectId={activeTowerId || ''}
              readOnly={!isTowerMode}
            />
          ) : tab === 'purchase-orders' && canPurchaseOrders ? (
            <PurchaseOrdersPage
              key={`po-${activeTowerId || 'project'}`}
              embedded
              defaultProjectId={p.id}
              defaultSubprojectId={activeTowerId || ''}
              readOnly={!isTowerMode}
            />
          ) : tab === 'abstracts' && canBills ? (
            <BillsPage
              key={`abstracts-${activeTowerId || 'project'}`}
              embedded
              defaultProjectId={p.id}
              defaultSubprojectId={activeTowerId || ''}
              defaultView="abstract"
              readOnly={!isTowerMode}
            />
          ) : tab === 'bills' && canBills ? (
            <BillsPage
              key={`bills-${activeTowerId || 'project'}`}
              embedded
              defaultProjectId={p.id}
              defaultSubprojectId={activeTowerId || ''}
              defaultView="bill"
              readOnly={!isTowerMode}
            />
          ) : tab === 'payments' && canPayments ? (
            <AccountsQueuePage
              key={`payments-${activeTowerId || 'project'}`}
              embedded
              defaultProjectId={p.id}
              defaultSubprojectId={activeTowerId || ''}
            />
          ) : tab === 'approvers' && isTowerMode && canApprovers ? (
            <ApprovalsPage
              key={`approvers-${activeTowerId}`}
              embedded
              defaultProjectId={p.id}
              defaultSubprojectId={activeTowerId}
            />
          ) : (
            <DetailsView data={data} kind="project" />
          )}
        </section>
      </div>

      {showAddTower && (
        <AddSubprojectModal
          project={p}
          existingSubs={subs}
          onClose={() => setShowAddTower(false)}
          onCreated={() => { load(); }}
        />
      )}
    </AppShell>
  );
}
