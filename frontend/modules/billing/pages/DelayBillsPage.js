'use client';
import SearchableSelect from '@/components/SearchableSelect';
import { useCallback, useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import { apiGet } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { inr, fmtDate } from '@/lib/format';

export default function DelayBillsPage() {
  const toast = useToast();
  const [data, setData] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [users, setUsers] = useState([]);
  const [filters, setFilters] = useState({ user_id: '', from: '', to: '' });

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page) });
      Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
      const result = await apiGet(`/bills/delay-report?${params}`);
      setData(result.data || []);
      setMeta(result);
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [filters, page, toast]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    apiGet('/users?page=1&per_page=100')
      .then((result) => setUsers(result.data || []))
      .catch((e) => toast(errMsg(e), 'err'));
  }, [toast]);

  const updateFilter = (key, value) => {
    setFilters((current) => ({ ...current, [key]: value }));
    setPage(1);
  };

  return (
    <AppShell title="Delay Bill Report">
      <div className="page-head">
        <div><h1>Delay Bill Report</h1><span className="sub">Bills pending approval, owner and time range</span></div>
        <button className="btn" onClick={load}>Refresh</button>
      </div>
      <div className="card card-pad mb14">
        <div className="form-grid">
          <div className="field"><label>Pending with</label><SearchableSelect className="input" value={filters.user_id} onChange={(e) => updateFilter('user_id', e.target.value)}><option value="">All approvers</option>{users.map((user) => <option value={user.id} key={user.id}>{user.name}</option>)}</SearchableSelect></div>
          <div className="field"><label>Submitted from</label><input className="input" type="date" value={filters.from} onChange={(e) => updateFilter('from', e.target.value)} /></div>
          <div className="field"><label>Submitted to</label><input className="input" type="date" value={filters.to} onChange={(e) => updateFilter('to', e.target.value)} /></div>
        </div>
      </div>
      <div className="card table-wrap">
        <table className="tbl">
          <thead><tr><th>Bill</th><th>Project / Subproject</th><th>Vendor</th><th>Pending with</th><th>Pending since</th><th>Days</th><th>Net payable</th></tr></thead>
          <tbody>
            {data.map((row) => <tr key={row.id}>
              <td><a href={`/bills/${row.id}`}><b>{row.abstract_number}</b></a><div className="hint">RA {row.ra_no}</div></td>
              <td>{row.project?.name || row.work_order?.project?.name || '—'} / {row.subproject?.name || row.work_order?.subproject?.name || '—'}</td>
              <td>{row.vendor?.name || row.work_order?.vendor?.name || '—'}</td>
              <td>{row.pending_user || '—'}</td>
              <td>{fmtDate(row.pending_since)}</td>
              <td><b>{row.days_pending}</b></td>
              <td>{inr(row.net_payable)}</td>
            </tr>)}
            {!data.length && <tr><td colSpan={7}><div className="empty">No delayed bills match these filters.</div></td></tr>}
          </tbody>
        </table>
        <PaginationControls meta={meta} itemCount={data.length} onPageChange={setPage} />
      </div>
    </AppShell>
  );
}
