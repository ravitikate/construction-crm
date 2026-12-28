'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { Fragment, useEffect, useState, useCallback } from 'react';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import { RowToggle, useExpandableRows } from '@/components/DataTableControls';
import Modal from '@/components/Modal';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { confirmAction } from '@/lib/sweet-alert';
import { IcEdit, IcTrash } from '@/components/Icons';

export default function VendorsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [vendors, setVendors] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const expand = useExpandableRows();

  const can = (a) => hasPerm(user, 'vendors', a);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (search) params.set('search', search);
      const result = await apiGet(`/vendors?${params}`);
      setVendors(result.data || []);
      setMeta(result);
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [page, search, toast]);

  useEffect(() => { load(); }, [load]);

  const rows = vendors;

  const openCreate = () => setModal({
    name: '', contact_person: '', email: '', phone: '', gstin: '', pan: '', address: '',
    category: 'contractor', username: '', password: '',
  });

  const save = async () => {
    setBusy(true);
    try {
      const payload = { ...modal };
      delete payload.users;
      delete payload.hasLogin;
      if (!payload.username?.trim()) delete payload.username;
      if (!payload.password) delete payload.password;
      if (modal.id) {
        await apiPut(`/vendors/${modal.id}`, payload);
      } else await apiPost('/vendors', payload);
      toast(modal.id ? 'Updated' : 'Created');
      setModal(null); await load();
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const del = async (r) => {
    if (!(await confirmAction(`Delete ${r.name}?`, { confirmText: 'Delete', danger: true }))) return;
    try { await apiDelete(`/vendors/${r.id}`); toast('Deleted'); await load(); } catch (e) { toast(errMsg(e), 'err'); }
  };

  return (
    <AppShell title="Vendors" crumbs={<><b>Home</b> • Vendors</>}>
      <div className="page-head">
        <h1>Vendors</h1>
        <span className="sub">Contractors and consultants who receive work orders. Vendors are a separate entity from Clients.</span>
        <div className="actions">
          <input className="input" style={{ width: 200 }} placeholder="Search vendors…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          {can('create') && <button className="btn primary" onClick={openCreate}>+ Add Vendor</button>}
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table className="tbl responsive-tbl">
            <thead>
              <tr>
                <th>Name</th>
                <th className="col-extra">Contact Person</th>
                <th className="col-extra">Category</th>
                <th className="col-extra">Username</th>
                <th className="col-extra">Email</th>
                <th className="col-extra">Phone</th>
                <th className="col-extra">GSTIN</th>
                <th className="num col-extra">Work Orders</th>
                <th style={{ width: 96, textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => {
                const loginUser = r.users?.[0];
                const open = expand.isOpen(r.id);
                return (
                  <Fragment key={r.id}>
                    <tr className={open ? 'row-expanded' : undefined}>
                      <td className="strong">
                        <div className="row-lead">
                          <RowToggle open={open} onClick={() => expand.toggle(r.id)} label={r.name} />
                          <span>{r.name}</span>
                        </div>
                      </td>
                      <td className="col-extra">{r.contact_person || '—'}</td>
                      <td className="col-extra"><span className="pill gray" style={{ textTransform: 'capitalize' }}>{r.category}</span></td>
                      <td className="col-extra mono">{loginUser?.username || '—'}</td>
                      <td className="col-extra">{r.email || '—'}</td>
                      <td className="col-extra">{r.phone || '—'}</td>
                      <td className="col-extra mono">{r.gstin || '—'}</td>
                      <td className="num col-extra">{r.work_orders_count ?? 0}</td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="flex" style={{ gap: 5, justifyContent: 'flex-end' }}>
                          {can('edit') && <button className="btn xs icon-action" aria-label="Edit vendor" title="Edit vendor" onClick={() => setModal({ ...r, username: loginUser?.username || '', password: '', hasLogin: !!loginUser })}><IcEdit /></button>}
                          {can('delete') && <button className="btn xs danger icon-action" aria-label="Delete vendor" title="Delete vendor" onClick={() => del(r)}><IcTrash /></button>}
                        </div>
                      </td>
                    </tr>
                    {open && (
                      <tr className="row-detail">
                        <td colSpan={9}>
                          <div className="row-detail-grid">
                            <div className="row-detail-item"><span>Contact Person</span><b>{r.contact_person || '—'}</b></div>
                            <div className="row-detail-item"><span>Category</span><b style={{ textTransform: 'capitalize' }}>{r.category || '—'}</b></div>
                            <div className="row-detail-item"><span>Username</span><b className="mono">{loginUser?.username || '—'}</b></div>
                            <div className="row-detail-item"><span>Email</span><b>{r.email || '—'}</b></div>
                            <div className="row-detail-item"><span>Phone</span><b>{r.phone || '—'}</b></div>
                            <div className="row-detail-item"><span>GSTIN</span><b className="mono">{r.gstin || '—'}</b></div>
                            <div className="row-detail-item"><span>Work Orders</span><b>{r.work_orders_count ?? 0}</b></div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {rows.length === 0 && <tr><td colSpan={9}><div className="empty"><div className="big">🚚</div>No vendors yet</div></td></tr>}
            </tbody>
          </table>
        </div>
        <PaginationControls meta={meta} itemCount={rows.length} onPageChange={setPage} />
      </div>

      {modal && (
        <Modal title={modal.id ? `Edit ${modal.name}` : 'Add Vendor'} onClose={() => setModal(null)}
          footer={<><button className="btn" onClick={() => setModal(null)}>Cancel</button><button className="btn primary" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : 'Save'}</button></>}>
          <div className="form-grid">
            <div className="field span-2"><label>Name *</label><input className="input" value={modal.name} onChange={(e) => setModal({ ...modal, name: e.target.value })} /></div>
            <div className="field"><label>Contact person</label><input className="input" value={modal.contact_person || ''} onChange={(e) => setModal({ ...modal, contact_person: e.target.value })} /></div>
            <div className="field"><label>Category</label>
              <SearchableSelect className="input" value={modal.category} onChange={(e) => setModal({ ...modal, category: e.target.value })}>
                <option value="contractor">Contractor</option><option value="consultant">Consultant</option>
              </SearchableSelect>
            </div>
            <div className="field"><label>Email</label><input className="input" type="email" value={modal.email || ''} onChange={(e) => setModal({ ...modal, email: e.target.value })} /></div>
            <div className="field"><label>Phone</label><input className="input" value={modal.phone || ''} onChange={(e) => setModal({ ...modal, phone: e.target.value })} /></div>
            <div className="field"><label>GSTIN</label><input className="input" value={modal.gstin || ''} onChange={(e) => setModal({ ...modal, gstin: e.target.value })} /></div>
            <div className="field"><label>PAN</label><input className="input" value={modal.pan || ''} onChange={(e) => setModal({ ...modal, pan: e.target.value })} /></div>
            <div className="field span-full"><label>Address</label><input className="input" value={modal.address || ''} onChange={(e) => setModal({ ...modal, address: e.target.value })} /></div>
            <div className="field span-full"><div className="divider" style={{ margin: '4px 0' }} /><b style={{ fontSize: 13 }}>{modal.hasLogin ? 'Login account' : 'Login account (optional)'}</b><div className="hint">{modal.hasLogin ? 'Passwords are encrypted and cannot be viewed. Enter a new password only to reset it.' : 'Creates a user who can log in as vendor to raise abstracts'}</div></div>
            <div className="field"><label>Username</label><input className="input" value={modal.username || ''} onChange={(e) => setModal({ ...modal, username: e.target.value })} /></div>
            <div className="field"><label>{modal.hasLogin ? 'New password (leave blank to keep)' : 'Password'}</label><input className="input" type="password" value={modal.password || ''} onChange={(e) => setModal({ ...modal, password: e.target.value })} /></div>
          </div>
        </Modal>
      )}
    </AppShell>
  );
}
