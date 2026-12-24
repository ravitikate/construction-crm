'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import DetailsView from '@/components/DetailsView';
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
  const [error, setError] = useState('');
  const [tab, setTab] = useState('overview');
  const canViewSubprojects = user?.user_type !== 'vendor' && hasPerm(user, 'subprojects', 'view');
  const billingOn = moduleEnabled('billing');
  const purchaseOn = moduleEnabled('purchase');
  const settingsOn = moduleEnabled('settings');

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

  useEffect(() => { load(); }, [load]);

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

  return (
    <AppShell title="Project Details" crumbs={<><b>Home</b> • <Link className="hl-link" href="/projects">Projects</Link> • <b>{p.name}</b></>}>
      <div className="page-head">
        <div>
          <h1>{p.name} {p.short_code ? <span className="pill gray mono">{p.short_code}</span> : null}</h1>
          <span className="sub">
            {p.location || 'No location'}{p.client ? ` • Client: ${p.client.name}` : ''} • {subs.length} tower{subs.length !== 1 ? 's' : ''}
          </span>
        </div>
        <div className="actions" style={{ flexWrap: 'wrap' }}>
          {hasPerm(user, 'subprojects', 'create') && <Link className="btn sm primary" href="/projects">+ Subproject</Link>}
          {billingOn && hasPerm(user, 'approval_flows', 'view') && <Link className="btn sm" href="/approvals">Approvers</Link>}
          {billingOn && hasPerm(user, 'budgets', 'view') && <Link className="btn sm" href="/budgets">Budgets</Link>}
          {purchaseOn && hasPerm(user, 'purchase_orders', 'view') && <Link className="btn sm" href="/purchase-orders">Purchase Orders</Link>}
          {billingOn && hasPerm(user, 'work_orders', 'view') && <Link className="btn sm" href="/work-orders">Work Orders</Link>}
          {billingOn && hasPerm(user, 'bills', 'view') && <Link className="btn sm" href="/bills">Bills &amp; Abstracts</Link>}
          {billingOn && hasPerm(user, 'payments', 'view') && <Link className="btn sm" href="/accounts-queue">Accounts Queue</Link>}
          {billingOn && hasPerm(user, 'bills', 'view') && <Link className="btn sm" href="/billing-delay">Bill Delays</Link>}
          {settingsOn && hasPerm(user, 'masters', 'manage') && <Link className="btn sm" href="/settings/wbs?tab=wbs">Heads &amp; WBS</Link>}
          <Link className="btn sm" href="/projects">← All projects</Link>
        </div>
      </div>

      <div className="tabs mb14">
        <button type="button" className={tab === 'overview' ? 'on' : ''} onClick={() => setTab('overview')}>Overview &amp; Combined Totals</button>
        <button type="button" className={tab === 'subprojects' ? 'on' : ''} onClick={() => setTab('subprojects')}>Subprojects / Towers ({subs.length})</button>
      </div>

      {tab === 'subprojects' ? (
        <div className="card">
          <div className="table-wrap">
            <table className="tbl">
              <thead>
                <tr><th>Tower / Subproject</th><th>Code</th><th>Members</th><th>Quick Actions</th></tr>
              </thead>
              <tbody>
                {subs.map((s) => (
                  <tr key={s.id}>
                    <td className="strong">
                      {canViewSubprojects ? <Link className="hl-link" href={`/subprojects/${s.id}`}>{s.name}</Link> : s.name}
                    </td>
                    <td className="mono muted">{s.code || '—'}</td>
                    <td>
                      {s.members?.length ? s.members.map((m) => (
                        <span key={m.id} className="pill blue" style={{ marginRight: 4, marginBottom: 2 }}>{m.name}</span>
                      )) : <span className="muted">None assigned</span>}
                    </td>
                    <td>
                      <div className="flex" style={{ gap: 5, flexWrap: 'wrap' }}>
                        {canViewSubprojects && <Link className="btn xs primary" href={`/subprojects/${s.id}`}>Open</Link>}
                        {billingOn && hasPerm(user, 'approval_flows', 'view') && <Link className="btn xs" href="/approvals">Approvers</Link>}
                        {billingOn && hasPerm(user, 'budgets', 'view') && <Link className="btn xs" href="/budgets">Budget</Link>}
                        {purchaseOn && hasPerm(user, 'purchase_orders', 'view') && <Link className="btn xs" href="/purchase-orders">PO</Link>}
                        {billingOn && hasPerm(user, 'work_orders', 'view') && <Link className="btn xs" href="/work-orders">WO</Link>}
                        {billingOn && hasPerm(user, 'bills', 'view') && <Link className="btn xs" href="/bills">Bills</Link>}
                        {billingOn && hasPerm(user, 'payments', 'view') && <Link className="btn xs" href="/accounts-queue">Accounts Queue</Link>}
                      </div>
                    </td>
                  </tr>
                ))}
                {subs.length === 0 && (
                  <tr><td colSpan={4}><div className="empty">No towers yet. <Link className="hl-link" href="/projects">Add a subproject / tower</Link>.</div></td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <DetailsView data={data} kind="project" />
      )}
    </AppShell>
  );
}
