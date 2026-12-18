'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import { apiGet } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { fmtDateTime } from '@/lib/format';

const CH_ICON = { email: '✉️', sms: '📱', whatsapp: '💬' };

export default function NotificationsPage() {
  const toast = useToast();
  const [logs, setLogs] = useState([]);
  const [channel, setChannel] = useState('');
  const [page, setPage] = useState(1);
  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const qs = new URLSearchParams({ page: String(page) });
    if (channel) qs.set('channel', channel);
    setLoading(true);
    apiGet(`/notifications?${qs}`).then((d) => { setLogs(Array.isArray(d) ? d : (d.data || [])); setMeta(Array.isArray(d) ? null : d); }).catch((e) => toast(errMsg(e), 'err')).finally(() => setLoading(false));
  }, [channel, page, toast]);

  return (
    <AppShell title="Notifications" crumbs={<><b>Home</b> • Notifications</>}>
      <div className="page-head">
        <h1>Bill Tracking Notifications</h1>
        <span className="sub">Every approval-level update delivered to vendors & approvers on email, SMS and WhatsApp</span>
        <div className="actions">
          <SearchableSelect className="input" style={{ width: 150 }} value={channel} onChange={(e) => { setChannel(e.target.value); setPage(1); }}>
            <option value="">All channels</option><option value="email">Email</option><option value="sms">SMS</option><option value="whatsapp">WhatsApp</option>
          </SearchableSelect>
        </div>
      </div>
      <div className="card">
        <div className="table-wrap">
          {loading && <div className="card-pad"><span className="spinner" /> Loading notifications…</div>}
          {!loading && <table className="tbl">
            <thead><tr><th style={{ width: 100 }}>Channel</th><th>To</th><th>Subject</th><th>Message</th><th>Status</th><th>When</th></tr></thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td><span className="pill blue">{CH_ICON[l.channel]} {l.channel}</span></td>
                  <td className="mono" style={{ fontSize: 12 }}>{l.to_address}</td>
                  <td className="strong" style={{ maxWidth: 220 }}>{l.subject}</td>
                  <td className="muted" style={{ fontSize: 12, maxWidth: 380, whiteSpace: 'pre-line' }}>{l.body}</td>
                  <td><span className={`pill ${l.status === 'sent' ? 'green' : 'red'}`}>{l.status}</span></td>
                  <td style={{ whiteSpace: 'nowrap', fontSize: 12 }}>{fmtDateTime(l.created_at)}</td>
                </tr>
              ))}
              {logs.length === 0 && <tr><td colSpan={6}><div className="empty">No notifications yet</div></td></tr>}
            </tbody>
          </table>}
          {!loading && meta && <PaginationControls meta={meta} itemCount={logs.length} onPageChange={setPage} loading={loading} />}
        </div>
      </div>
    </AppShell>
  );
}
