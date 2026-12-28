'use client';

import { useCallback, useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import Modal from '@/components/Modal';
import SearchableSelect from '@/components/SearchableSelect';
import PaginationControls from '@/components/PaginationControls';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { confirmAction } from '@/lib/sweet-alert';
import { IcEdit, IcTrash } from '@/components/Icons';

const STATUS_BADGE = { draft: 'gray', submitted: 'blue', won: 'green', lost: 'red' };
const EMPTY = { project_id: '', subproject_id: '', vendor_id: '', title: '', reference_number: '', due_date: '', quoted_amount: '', status: 'draft', notes: '', auto_extend_mins: 2, bid_step_pct: 1 };

export default function BiddingPage() {
  const toast = useToast();
  const [bids, setBids] = useState([]);
  const [projects, setProjects] = useState([]);
  const [subs, setSubs] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [products, setProducts] = useState([]);
  const [meta, setMeta] = useState(null);
  const [counts, setCounts] = useState({ total: 0, submitted: 0, won: 0, lost: 0 });
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState('all');

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page), bucket: tab });
      const [b, p, v, pr] = await Promise.all([
        apiGet(`/bids?${params}`),
        apiGet('/projects?page=1&per_page=100'),
        apiGet('/vendors?page=1&per_page=100'),
        apiGet('/products?active=1&page=1&per_page=100').catch(() => []),
      ]);
      setBids(b.data || []);
      setMeta(b);
      setCounts(b.counts || { total: 0, submitted: 0, won: 0, lost: 0 });
      setProjects(Array.isArray(p) ? p : (p?.data || []));
      setVendors(Array.isArray(v) ? v : (v?.data || []));
      setProducts(Array.isArray(pr) ? pr : (pr?.data || []));
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [page, tab, toast]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!modal?.project_id) { setSubs([]); return; }
    apiGet(`/subprojects?project_id=${modal.project_id}&page=1&per_page=100`)
      .then((r) => setSubs(Array.isArray(r) ? r : (r?.data || [])))
      .catch(() => setSubs([]));
  }, [modal?.project_id]);

  const save = async () => {
    if (!modal.title?.trim()) { toast('Enter a bid title.', 'err'); return; }
    if (!modal.id && !modal.project_id) { toast('Select a project.', 'err'); return; }
    setBusy(true);
    try {
      if (modal.id) {
        await apiPut(`/bids/${modal.id}`, {
          title: modal.title.trim(),
          quoted_amount: modal.quoted_amount !== '' ? Number(modal.quoted_amount) : null,
          status: modal.status || 'draft',
          notes: modal.notes || null,
        });
      } else {
        await apiPost('/bids', {
          project_id: Number(modal.project_id),
          subproject_id: modal.subproject_id ? Number(modal.subproject_id) : null,
          vendor_id: modal.vendor_id ? Number(modal.vendor_id) : null,
          title: modal.title.trim(),
          reference_number: modal.reference_number || null,
          due_date: modal.due_date || null,
          quoted_amount: modal.quoted_amount !== '' ? Number(modal.quoted_amount) : null,
          status: modal.status || 'draft',
          notes: modal.notes || null,
        });
      }
      toast(modal.id ? 'Bid updated' : 'Bid created');
      setModal(null);
      await load();
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const del = async (bid) => {
    if (!(await confirmAction(`Delete bid "${bid.title}"?`, { confirmText: 'Delete', danger: true }))) return;
    try { await apiDelete(`/bids/${bid.id}`); toast('Deleted'); await load(); } catch (e) { toast(errMsg(e), 'err'); }
  };

  const pName = (id) => projects.find((x) => Number(x.id) === Number(id))?.name || `#${id}`;
  const vName = (id) => vendors.find((x) => Number(x.id) === Number(id))?.name || '—';

  return (
    <AppShell title="Bidding" crumbs={<><b>Home</b> • <b>Bids &amp; Tenders</b></>}>
      <div className="page-head">
        <div>
          <h1>Bids &amp; Tenders</h1>
          <span className="sub">Capture and compare vendor quotations against project budgets</span>
        </div>
        <div className="actions">
          <button className="btn primary" onClick={() => setModal({ ...EMPTY, project_id: projects[0]?.id ? String(projects[0].id) : '' })}>+ New Bid</button>
        </div>
      </div>

      <div className="tabs" style={{ marginBottom: 14 }}>
        {[
          ['all', 'All Bids'],
          ['new', 'New (Draft)'],
          ['live', 'Live (Submitted)'],
          ['next', 'Next (Upcoming)'],
          ['old', 'Old (Won / Lost)'],
        ].map(([k, label]) => (
          <button key={k} type="button" className={tab === k ? 'on' : ''} onClick={() => { setTab(k); setPage(1); }}>{label}</button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginBottom: 14 }}>
        <div className="card card-pad"><div className="muted" style={{ fontSize: 12 }}>Total Bids</div><div style={{ fontSize: 22, fontWeight: 700, marginTop: 4 }}>{counts.total}</div></div>
        <div className="card card-pad"><div className="muted" style={{ fontSize: 12 }}>Submitted</div><div style={{ fontSize: 22, fontWeight: 700, marginTop: 4, color: 'var(--primary)' }}>{counts.submitted}</div></div>
        <div className="card card-pad"><div className="muted" style={{ fontSize: 12 }}>Won (Result)</div><div style={{ fontSize: 22, fontWeight: 700, marginTop: 4, color: 'var(--green)' }}>{counts.won}</div></div>
        <div className="card card-pad"><div className="muted" style={{ fontSize: 12 }}>Lost</div><div style={{ fontSize: 22, fontWeight: 700, marginTop: 4, color: 'var(--danger, #ef4444)' }}>{counts.lost}</div></div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr><th>Title</th><th>Ref #</th><th>Project</th><th>Vendor</th><th>Due Date</th><th className="num">Quoted Amount (₹)</th><th>Status</th><th style={{ width: 90 }} /></tr>
            </thead>
            <tbody>
              {bids.map((b) => (
                <tr key={b.id}>
                  <td className="strong">{b.title}</td>
                  <td className="mono muted">{b.reference_number || '—'}</td>
                  <td>{b.project?.name || pName(b.project_id)}</td>
                  <td>{b.vendor?.name || vName(b.vendor_id)}</td>
                  <td>{b.due_date ? String(b.due_date).slice(0, 10) : '—'}</td>
                  <td className="num">{b.quoted_amount !== null && b.quoted_amount !== undefined ? Number(b.quoted_amount).toLocaleString('en-IN') : '—'}</td>
                  <td><span className={`pill ${STATUS_BADGE[b.status] || 'gray'}`}>{b.status || 'draft'}</span></td>
                  <td>
                    <div className="flex" style={{ gap: 5, justifyContent: 'flex-end' }}>
                      <button type="button" className="btn xs" title="Duplicate bid" onClick={() => setModal({ ...EMPTY, project_id: String(b.project_id || ''), subproject_id: String(b.subproject_id || ''), vendor_id: String(b.vendor_id || ''), title: `${b.title} (Copy)`, quoted_amount: b.quoted_amount ?? '', notes: b.notes || '' })}>Copy</button>
                      <button type="button" className="btn xs icon-action" title="Edit" onClick={() => setModal({ ...b, project_id: String(b.project_id || ''), subproject_id: String(b.subproject_id || ''), vendor_id: String(b.vendor_id || ''), quoted_amount: b.quoted_amount ?? '' })}><IcEdit /></button>
                      <button type="button" className="btn xs danger icon-action" title="Delete" onClick={() => del(b)}><IcTrash /></button>
                    </div>
                  </td>
                </tr>
              ))}
              {bids.length === 0 && <tr><td colSpan={8}><div className="empty">No bids yet. Click “+ New Bid” to capture the first vendor quotation.</div></td></tr>}
            </tbody>
          </table>
        </div>
        <PaginationControls meta={meta} itemCount={bids.length} onPageChange={setPage} />
      </div>

      {modal && (
        <Modal title={modal.id ? 'Edit Bid' : 'New Bid'} onClose={() => setModal(null)}
          footer={<><button className="btn" onClick={() => setModal(null)}>Cancel</button><button className="btn primary" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : 'Save'}</button></>}>
          <datalist id="bid-products">{products.map((pr) => <option key={pr.id} value={pr.name}>{[pr.code, pr.unit, pr.default_rate].filter(Boolean).join(' · ')}</option>)}</datalist>
          <div className="form-grid">
            <div className="field span-2"><label>Bid / Product title *</label><input className="input" list="bid-products" value={modal.title} onChange={(e) => setModal({ ...modal, title: e.target.value })} placeholder="e.g. TMT Steel Supply Q1" /></div>
            {!modal.id && (
              <>
                <div className="field"><label>Project *</label>
                  <SearchableSelect className="input" value={modal.project_id} onChange={(e) => setModal({ ...modal, project_id: e.target.value, subproject_id: '' })}>
                    <option value="">— Select —</option>
                    {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </SearchableSelect>
                </div>
                <div className="field"><label>Tower / Subproject</label>
                  <SearchableSelect className="input" value={modal.subproject_id} onChange={(e) => setModal({ ...modal, subproject_id: e.target.value })}>
                    <option value="">— Optional —</option>
                    {subs.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </SearchableSelect>
                </div>
                <div className="field"><label>Vendor</label>
                  <SearchableSelect className="input" value={modal.vendor_id} onChange={(e) => setModal({ ...modal, vendor_id: e.target.value })}>
                    <option value="">— Select —</option>
                    {vendors.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                  </SearchableSelect>
                </div>
                <div className="field"><label>Reference #</label><input className="input" value={modal.reference_number || ''} onChange={(e) => setModal({ ...modal, reference_number: e.target.value })} /></div>
                <div className="field"><label>Due date</label><input className="input" type="date" value={modal.due_date || ''} onChange={(e) => setModal({ ...modal, due_date: e.target.value })} /></div>
              </>
            )}
            <div className="field"><label>Quoted amount (₹)</label><input className="input" type="number" min="0" step="0.01" value={modal.quoted_amount} onChange={(e) => setModal({ ...modal, quoted_amount: e.target.value })} /></div>
            <div className="field"><label>Status</label>
              <select className="input" value={modal.status || 'draft'} onChange={(e) => setModal({ ...modal, status: e.target.value })}>
                <option value="draft">Draft</option>
                <option value="submitted">Submitted</option>
                <option value="won">Won</option>
                <option value="lost">Lost</option>
              </select>
            </div>
            <div className="field"><label>Auto-extend (last min)</label><input className="input" type="number" min="1" max="30" value={modal.auto_extend_mins ?? 2} onChange={(e) => setModal({ ...modal, auto_extend_mins: e.target.value })} /></div>
            <div className="field"><label>Next bid step (%)</label><input className="input" type="number" min="0.1" step="0.5" max="50" value={modal.bid_step_pct ?? 1} onChange={(e) => setModal({ ...modal, bid_step_pct: e.target.value })} /></div>
            <div className="field span-full"><label>Notes</label><textarea className="input" rows={2} value={modal.notes || ''} onChange={(e) => setModal({ ...modal, notes: e.target.value })} /></div>
          </div>
        </Modal>
      )}
    </AppShell>
  );
}
