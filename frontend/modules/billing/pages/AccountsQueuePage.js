'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import { apiGet } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { inr } from '@/lib/format';

const PAY_PILL = {
  Paid: 'green',
  'Partially Paid': 'amber',
  Unpaid: 'red',
};

export default function AccountsQueuePage({ embedded = false, defaultProjectId = '', defaultSubprojectId = '' } = {}) {
  const { user } = useAuth();
  const toast = useToast();
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const canPay = !!(user?.is_admin || hasPerm(user, 'payments', 'create'));

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (defaultProjectId) params.set('project_id', String(defaultProjectId));
      if (defaultSubprojectId) params.set('subproject_id', String(defaultSubprojectId));
      if (search) params.set('search', search);
      const result = await apiGet(`/bills/accounts-queue?${params}`);
      setRows(result.data || []);
      setMeta(result);
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [page, search, defaultProjectId, defaultSubprojectId, toast]);

  useEffect(() => { load(); }, [load]);

  const content = (
    <>
      <div className="page-head">
        <div>
          {embedded ? <h3 className="card-title" style={{ margin: 0 }}>Payments / Accounts Queue</h3> : <h1>Accounts Queue</h1>}
          <span className="sub">Fully approved Tax Bills awaiting debit verification and payment</span>
        </div>
        <div className="actions">
          <input className="input" placeholder="Search bill / invoice / vendor…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <button className="btn" onClick={load}>Refresh</button>
        </div>
      </div>
      <div className="card table-wrap">
        <table className="tbl">
          <thead>
            <tr>
              <th>Bill</th>
              <th>Vendor</th>
              <th>Project</th>
              <th className="num">Approved Amount</th>
              <th className="num">Paid</th>
              <th className="num">Balance</th>
              <th>Status</th>
              <th style={{ width: 140 }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const paid = Number(row.paid_amount || 0);
              const balance = Math.max(0, Number(row.net_payable || 0) - paid);
              const payStatus = row.payment_status || (balance <= 0.01 ? 'Paid' : paid > 0 ? 'Partially Paid' : 'Unpaid');
              const billNumber = row.bill_number || row.abstract_number;
              const href = `/bills/${row.id}?tab=bill`;
              return (
                <tr key={row.id}>
                  <td>
                    <Link className="hl-link mono" href={href}><b>{billNumber}</b></Link>
                    {row.invoice_number && (
                      <div className="muted" style={{ fontSize: 11.5 }}>Inv: {row.invoice_number}</div>
                    )}
                  </td>
                  <td>{row.vendor?.name || row.work_order?.vendor || '—'}</td>
                  <td>{row.project?.name || row.work_order?.project || '—'}</td>
                  <td className="num" style={{ whiteSpace: 'nowrap' }}>{inr(row.net_payable)}</td>
                  <td className="num" style={{ whiteSpace: 'nowrap', color: paid > 0 ? 'var(--green)' : undefined }}>{inr(paid)}</td>
                  <td className="num strong" style={{ whiteSpace: 'nowrap', color: balance > 0.01 ? 'var(--red)' : 'var(--green)' }}>{inr(balance)}</td>
                  <td>
                    <span className={`pill ${PAY_PILL[payStatus] || 'gray'}`} style={{ fontSize: 11 }}>{payStatus}</span>
                  </td>
                  <td>
                    <div className="flex" style={{ gap: 6, flexWrap: 'nowrap' }}>
                      {canPay && balance > 0.01 && (
                        <Link className="btn xs green" href={`${href}&pay=1`}>Pay</Link>
                      )}
                      <Link className="btn xs" href={href}>Open</Link>
                    </div>
                  </td>
                </tr>
              );
            })}
            {!rows.length && <tr><td colSpan={8}><div className="empty">No fully approved Tax Bills awaiting payment.</div></td></tr>}
          </tbody>
        </table>
        <PaginationControls meta={meta} itemCount={rows.length} onPageChange={setPage} />
      </div>
    </>
  );

  return embedded ? content : <AppShell title="Accounts Queue">{content}</AppShell>;
}
