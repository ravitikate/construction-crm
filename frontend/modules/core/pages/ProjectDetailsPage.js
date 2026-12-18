'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import DetailsView from '@/components/DetailsView';
import { apiGet } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { useAuth, hasPerm } from '@/lib/auth';

export default function ProjectDetailsPage() {
  const { id } = useParams();
  const router = useRouter();
  const { user } = useAuth();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const canViewSubprojects = user?.user_type !== 'vendor' && hasPerm(user, 'subprojects', 'view');
  const subprojectDetailsUnavailableMessage = user?.user_type === 'vendor'
    ? 'Tower details are not available to vendor accounts.'
    : "You don't have permission to view tower details.";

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
  return (
    <AppShell title="Project Details" crumbs={<><b>Home</b> • <Link className="hl-link" href="/projects">Projects</Link> • <b>{p.name}</b></>}>
      <div className="page-head">
        <div>
          <h1>{p.name} {p.short_code ? <span className="pill gray mono">{p.short_code}</span> : null}</h1>
          <span className="sub">
            {p.location || 'No location'}{p.client ? ` • Client: ${p.client.name}` : ''} • {p.subprojects?.length || 0} tower{(p.subprojects?.length || 0) !== 1 ? 's' : ''}
          </span>
        </div>
        <div className="actions">
          <Link className="btn" href="/projects">← All projects</Link>
        </div>
      </div>

      {/* Towers */}
      <div className="card card-pad mb14">
        <h3 className="card-title">Towers / Subprojects</h3>
        <div className="flex mt8" style={{ gap: 8, flexWrap: 'wrap' }}>
          {(p.subprojects || []).map((s) => (
            canViewSubprojects
              ? <Link key={s.id} href={`/subprojects/${s.id}`} className="chip" style={{ fontSize: 12.5, padding: '5px 12px', cursor: 'pointer' }}>
                  🏢 {s.name}{s.code ? ` (${s.code})` : ''}
                </Link>
              : <button key={s.id} type="button" className="chip muted" title={subprojectDetailsUnavailableMessage} aria-disabled="true" onClick={() => toast(subprojectDetailsUnavailableMessage, 'err')} style={{ fontSize: 12.5, padding: '5px 12px', cursor: 'not-allowed' }}>
                  🏢 {s.name}{s.code ? ` (${s.code})` : ''}
                </button>
          ))}
          {(p.subprojects || []).length === 0 && <span className="muted">No towers yet</span>}
        </div>
      </div>

      <DetailsView data={data} kind="project" />
    </AppShell>
  );
}
