'use client';
import { useCallback, useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import { apiGet } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { inr } from '@/lib/format';

export default function AccountsQueuePage() {
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (search) params.set('search', search);
      const result = await apiGet(`/bills/accounts-queue?${params}`);
      setRows(result.data || []);
      setMeta(result);
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [page, search, toast]);

  useEffect(() => { load(); }, [load]);

  return (
    <AppShell title="Accounts Queue">
      <div className="page-head">
        <div><h1>Accounts Queue</h1><span className="sub">Fully approved bills awaiting debit verification and payment</span></div>
        <div className="actions">
          <input className="input" placeholder="Search bill / vendor…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <button className="btn" onClick={load}>Refresh</button>
        </div>
      </div>
      <div className="card table-wrap">
        <table className="tbl">
          <thead><tr><th>Bill</th><th>Vendor</th><th>Project</th><th>Approved amount</th><th>Paid</th><th>Balance</th><th>Status</th></tr></thead>
          <tbody>
            {rows.map((row) => <tr key={row.id}>
              <td><a href={`/bills/${row.id}`}><b>{row.abstract_number}</b></a></td>
              <td>{row.vendor?.name || row.work_order?.vendor || '—'}</td>
              <td>{row.project?.name || row.work_order?.project || '—'}</td>
              <td>{inr(row.net_payable)}</td>
              <td>{inr(row.paid_amount || 0)}</td>
              <td>{inr(Math.max(0, (row.net_payable || 0) - (row.paid_amount || 0)))}</td>
              <td>{row.payment_status || 'Awaiting payment'}</td>
            </tr>)}
            {!rows.length && <tr><td colSpan={7}><div className="empty">No fully approved bills.</div></td></tr>}
          </tbody>
        </table>
        <PaginationControls meta={meta} itemCount={rows.length} onPageChange={setPage} />
      </div>
    </AppShell>
  );
}
