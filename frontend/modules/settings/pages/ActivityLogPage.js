'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { useEffect, useState, useCallback } from 'react';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import { apiGet } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { fmtDateTime } from '@/lib/format';

export default function ActivityLogPage() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState({ current_page: 1, has_more_pages: false, actions: [] });
  const [q, setQ] = useState('');
  const [action, setAction] = useState('');
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: String(page) });
      if (q) qs.set('q', q);
      if (action) qs.set('action', action);
      const d = await apiGet(`/activity-logs?${qs}`);
      setRows(d.data || []);
      setMeta({ ...d, actions: d.actions || [] });
    } catch (e) { toast(errMsg(e), 'err'); } finally { setLoading(false); }
  }, [q, action, page, toast]);

  useEffect(() => { load(); }, [load]);

  return (
    <AppShell title="Settings" crumbs={<><b>Home</b> • Settings • <b>Activity Log</b></>}>
      <div className="page-head">
        <div>
          <h1>Activity Log</h1>
          <span className="sub">Every action in the application — who did what, when, and to which record. Nothing is deleted from this log.</span>
        </div>
        <div className="actions">
          <input className="input" style={{ width: 220 }} placeholder="Search user / description…" value={q}
            onChange={(e) => { setQ(e.target.value); setPage(1); }} />
          <SearchableSelect className="input" style={{ width: 190 }} value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }}>
            <option value="">All actions</option>
            {meta.actions.map((a) => <option key={a} value={a}>{a}</option>)}
          </SearchableSelect>
        </div>
      </div>

      <div className="card">
        <div className="card-pad flex-between" style={{ borderBottom: '1px solid var(--border)' }}>
          <div className="muted" style={{ fontSize: 12.5 }}>{rows.length} log entries on this page{loading ? ' • loading…' : ''}</div>
        </div>
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th style={{ width: 150 }}>When</th><th style={{ width: 150 }}>User</th><th style={{ width: 190 }}>Action</th><th>Description</th><th style={{ width: 130 }}>IP</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="muted" style={{ fontSize: 12 }}>{fmtDateTime(r.created_at)}</td>
                  <td className="strong">{r.user_name || 'System'}</td>
                  <td><span className="pill blue mono" style={{ fontSize: 11 }}>{r.action}</span></td>
                  <td>{r.description}</td>
                  <td className="muted mono" style={{ fontSize: 11 }}>{r.ip || '—'}</td>
                </tr>
              ))}
              {rows.length === 0 && !loading && <tr><td colSpan={5}><div className="empty">No activity yet</div></td></tr>}
            </tbody>
          </table>
        </div>
        <PaginationControls meta={meta} itemCount={rows.length} onPageChange={setPage} loading={loading} />
      </div>
    </AppShell>
  );
}
