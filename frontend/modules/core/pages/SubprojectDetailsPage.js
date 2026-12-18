'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import DetailsView from '@/components/DetailsView';
import { apiGet } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { useAuth, hasPerm } from '@/lib/auth';

export default function SubprojectDetailsPage() {
  const { id } = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const canViewProject = user?.user_type !== 'vendor' && hasPerm(user, 'projects', 'view');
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
  return (
    <AppShell title="Tower Details" crumbs={<><b>Home</b> • <Link className="hl-link" href="/projects">Projects</Link> • {canViewProject ? <Link className="hl-link" href={`/projects/${p?.id}`}>{p?.name}</Link> : <span title={projectDetailsUnavailableMessage} role="button" aria-disabled="true" onClick={() => toast(projectDetailsUnavailableMessage, 'err')} style={{ cursor: 'not-allowed' }}>{p?.name}</span>} • <b>{s.name}</b></>}>
      <div className="page-head">
        <div>
          <h1>{s.name} {s.code ? <span className="pill gray mono">{s.code}</span> : null}</h1>
          <span className="sub">Tower of {canViewProject ? <Link className="hl-link" href={`/projects/${p?.id}`}>{p?.name}</Link> : <span role="button" aria-disabled="true" onClick={() => toast(projectDetailsUnavailableMessage, 'err')} style={{ cursor: 'not-allowed' }}>{p?.name}</span>}{s.location ? ` • ${s.location}` : ''}</span>
        </div>
        <div className="actions">
          {canViewProject
            ? <Link className="btn" href={`/projects/${p?.id}`}>← Project</Link>
            : <button className="btn" type="button" aria-disabled="true" title={projectDetailsUnavailableMessage} style={{ cursor: 'not-allowed' }} onClick={() => toast(projectDetailsUnavailableMessage, 'err')}>← Project</button>}
          <Link className="btn" href="/projects">All projects</Link>
        </div>
      </div>

      {/* Members */}
      {s.members?.length > 0 && (
        <div className="card card-pad mb14">
          <h3 className="card-title">Assigned members</h3>
          <div className="flex mt8" style={{ gap: 6, flexWrap: 'wrap' }}>
            {s.members.map((m) => <span key={m.id} className="pill blue">{m.name}</span>)}
          </div>
        </div>
      )}

      <DetailsView data={data} kind="subproject" />
    </AppShell>
  );
}
