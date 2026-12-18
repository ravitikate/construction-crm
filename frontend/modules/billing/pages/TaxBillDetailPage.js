'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import AppShell from '@/components/AppShell';
import { apiDownload, apiGet, apiPost } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { IcCheckCircle, IcDownload, IcHourglass, IcXCircle } from '@/components/Icons';
import { inr, fmtDate } from '@/lib/format';

export default function TaxBillDetailPage() {
  const { id } = useParams();
  const toast = useToast();
  const [bill, setBill] = useState(null);
  const [remarks, setRemarks] = useState('');
  const [busy, setBusy] = useState(false);
  const [downloadingDocumentId, setDownloadingDocumentId] = useState(null);

  const load = useCallback(async () => {
    try { setBill(await apiGet(`/tax-bills/${id}`)); }
    catch (e) { toast(errMsg(e), 'err'); }
  }, [id, toast]);

  useEffect(() => { load(); }, [load]);

  const act = async (decision) => {
    setBusy(true);
    try {
      await apiPost(`/tax-bills/${id}/act`, { decision, remarks });
      toast(`Bill ${decision}d`);
      setRemarks('');
      await load();
    } catch (e) { toast(errMsg(e), 'err'); }
    finally { setBusy(false); }
  };

  const downloadDocument = async (document) => {
    setDownloadingDocumentId(document.id);
    try { await apiDownload(`/bills/${bill.abstract_bill_id}/documents/${document.id}`, document.original_name); }
    catch (e) { toast(errMsg(e), 'err'); }
    finally { setDownloadingDocumentId(null); }
  };

  if (!bill) return <AppShell title="Bill"><div className="card card-pad"><span className="spinner" /> Loading Bill…</div></AppShell>;
  const approvals = bill.approvals || [];
  const currentApproval = bill.status === 'in_approval'
    ? approvals.find((approval) => approval.status === 'pending' && Number(approval.level) === Number(bill.current_level))
      || approvals.find((approval) => approval.status === 'pending')
    : null;

  return (
    <AppShell title="Tax Bill">
      <div className="page-head">
        <div>
          <h1>Bill {bill.bill_number}</h1>
          <span className="sub">Tax invoice {bill.invoice_number} · <span className={`pill ${bill.status === 'approved' ? 'green' : bill.status === 'rejected' ? 'red' : 'amber'}`}>{bill.status}</span></span>
        </div>
        <Link className="btn" href={`/bills/${bill.abstract_bill_id}`}>Open Abstract</Link>
      </div>

      <div className="stat-grid">
        <div className="stat"><div className="lbl">Project / Subproject</div><div className="val" style={{ fontSize: 16 }}>{bill.project} / {bill.subproject}</div></div>
        <div className="stat"><div className="lbl">Vendor</div><div className="val" style={{ fontSize: 16 }}>{bill.vendor}</div></div>
        <div className="stat"><div className="lbl">Tax Invoice Date</div><div className="val" style={{ fontSize: 16 }}>{fmtDate(bill.invoice_date)}</div></div>
        <div className="stat green"><div className="lbl">Invoice Total</div><div className="val" style={{ fontSize: 16 }}>{inr(bill.total_amount)}</div></div>
      </div>

      {bill.documents?.length > 0 && (
        <div className="card card-pad mb14">
          <h3 className="card-title">Tax invoice documents</h3>
          {bill.documents.map((document) => (
            <div className="flex-between mt8" key={document.id}>
              <span><b>{document.document_name}</b><span className="hint"> · {document.original_name}</span></span>
              <button type="button" className="btn xs icon-action" disabled={downloadingDocumentId === document.id}
                aria-label={`Download ${document.document_name}`} title={`Download ${document.document_name}`}
                onClick={() => downloadDocument(document)}><IcDownload /></button>
            </div>
          ))}
        </div>
      )}

      <div className="card card-pad mb14">
        <h3 className="card-title">Bill approval levels</h3>
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Level</th><th>Approver</th><th>Status</th><th>Remarks</th><th>Acted at</th></tr></thead>
            <tbody>
              {approvals.map((approval) => {
                const isCurrent = currentApproval?.level === approval.level;
                const isWaiting = approval.status === 'pending' && !isCurrent;
                const displayStatus = isWaiting ? 'waiting' : approval.status;
                return (
                <tr key={approval.level} style={isCurrent ? { background: 'var(--primary-soft)', fontWeight: 700 } : undefined}>
                  <td>Level {approval.level}</td><td>{approval.approver}</td>
                  <td>
                    <span className="ws-line">
                      {approval.status === 'approved' ? <IcCheckCircle size={15} style={{ color: 'var(--green)' }} />
                        : approval.status === 'rejected' ? <IcXCircle size={15} style={{ color: 'var(--red)' }} />
                          : <IcHourglass size={15} style={{ color: isCurrent ? 'var(--amber)' : 'var(--text-3)' }} />}
                      <span className={`pill ${approval.status === 'approved' ? 'green' : approval.status === 'skipped' ? 'gray' : approval.status === 'rejected' ? 'red' : isCurrent ? 'amber' : 'gray'}`}>
                        {isCurrent ? 'Pending now' : displayStatus}
                      </span>
                    </span>
                  </td>
                  <td>{approval.remarks || '—'}</td><td>{fmtDate(approval.acted_at)}</td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {bill.can_act && bill.status === 'in_approval' && (
        <div className="card card-pad">
          <h3 className="card-title">Your approval action</h3>
          <div className="field"><label>Remarks (required for rejection)</label><textarea className="input" value={remarks} onChange={(e) => setRemarks(e.target.value)} /></div>
          <div className="actions mt8">
            <button className="btn green" disabled={busy} onClick={() => act('approve')}>Approve Bill</button>
            <button className="btn danger" disabled={busy || !remarks.trim()} onClick={() => act('reject')}>Reject Bill</button>
          </div>
          <div className="hint mt8">Approval proceeds one level at a time. The next level becomes active after this approval.</div>
        </div>
      )}
    </AppShell>
  );
}
