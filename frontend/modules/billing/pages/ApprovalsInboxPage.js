'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import { apiGet } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { inr, fmtDate } from '@/lib/format';
import { IcEye } from '@/components/Icons';

export default function ApprovalsInboxPage() {
  const router = useRouter();
  const toast = useToast();
  const [bills, setBills] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (search) params.set('search', search);
      const result = await apiGet(`/bills/pending?${params}`);
      setBills(result.data || []);
      setMeta(result);
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [page, search, toast]);

  useEffect(() => { load(); }, [load]);

  return (
    <AppShell title="Approval Inbox" crumbs={<><b>Home</b> • <b>Approval Inbox</b></>}>
      <div className="page-head">
        <h1>Awaiting your approval</h1>
        <span className="sub">Abstract bills currently pending at your level</span>
        <div className="actions"><input className="input" placeholder="Search bill / vendor…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} /></div>
      </div>
      <div className="card">
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>RA Bill</th><th>Abstract No.</th><th>Project / Tower</th><th>Vendor</th><th className="num">Net Payable</th><th>Due</th><th></th></tr></thead>
            <tbody>
              {bills.map((b) => (
                <tr key={b.id}>
                  <td className="strong">RA-{b.ra_no}</td>
                  <td className="mono" style={{ fontSize: 12 }}>{b.abstract_number}</td>
                  <td>{b.work_order?.project} <span className="muted">/ {b.work_order?.subproject}</span></td>
                  <td>{b.work_order?.vendor}</td>
                  <td className="num strong">{inr(b.net_payable)}</td>
                  <td>{fmtDate(b.due_at)}</td>
                  <td><button type="button" className="btn sm primary icon-action" title="Review bill" aria-label="Review bill" onClick={() => router.push(`/bills/${b.id}`)}><IcEye /></button></td>
                </tr>
              ))}
              {bills.length === 0 && <tr><td colSpan={7}><div className="empty"><div className="big">✅</div>Nothing pending — you're all caught up!</div></td></tr>}
            </tbody>
          </table>
        </div>
        <PaginationControls meta={meta} itemCount={bills.length} onPageChange={setPage} />
      </div>
    </AppShell>
  );
}
