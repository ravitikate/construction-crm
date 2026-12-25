'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { useEffect, useState, useCallback } from 'react';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import Modal from '@/components/Modal';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import AddableSelect from '@/components/AddableSelect';
import { useOptions } from '@/lib/options';
import { confirmAction } from '@/lib/sweet-alert';
import { IcEdit, IcTrash } from '@/components/Icons';

const TABS = [
  { key: 'clients', label: 'Clients', perm: ['clients', 'view'] },
  { key: 'billing-companies', label: 'Billing Companies', perm: ['billing_companies', 'view'] },
];

export default function ClientsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const options = useOptions();
  const [tab, setTab] = useState('clients');
  const [clients, setClients] = useState([]);
  const [companies, setCompanies] = useState([]);
  const [meta, setMeta] = useState({ clients: null, companies: null });
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (search) params.set('search', search);
      const [c, b] = await Promise.all([
        apiGet(`/clients?${params}`),
        apiGet(`/billing-companies?${params}`),
      ]);
      setClients(c.data || []);
      setCompanies(b.data || []);
      setMeta({ clients: c, companies: b });
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [page, search, toast]);

  useEffect(() => { load(); }, [load]);

  const moduleKey = tab === 'clients' ? 'clients' : 'billing_companies';
  const can = (a) => hasPerm(user, moduleKey, a);
  const rows = tab === 'clients' ? clients : companies;
  const activeMeta = tab === 'clients' ? meta.clients : meta.companies;

  const openCreate = () => {
    if (tab === 'clients') setModal({ kind: 'clients', name: '', location_id: '', email: '', phone: '', gstin: '', address: '', username: '', password: '' });
    else setModal({ kind: 'billing-companies', name: '', client_id: clients[0]?.id || '', email: '', phone: '', gstin: '', address: '', username: '', password: '' });
  };

  const save = async () => {
    setBusy(true);
    try {
      const kind = modal.kind;
      const payload = { ...modal };
      delete payload.kind;
      delete payload.login_user;
      delete payload.hasLogin;
      if (!payload.username?.trim()) delete payload.username;
      if (!payload.password) delete payload.password;
      if (modal.id) {
        await apiPut(`/${kind}/${modal.id}`, payload);
      } else await apiPost(`/${kind}`, payload);
      toast(modal.id ? 'Updated' : 'Created');
      setModal(null); await load();
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const del = async (r) => {
    if (!(await confirmAction(`Delete ${r.name}?`, { confirmText: 'Delete', danger: true }))) return;
    try { await apiDelete(`/${tab}/${r.id}`); toast('Deleted'); await load(); } catch (e) { toast(errMsg(e), 'err'); }
  };

  return (
    <AppShell title="Clients" crumbs={<><b>Home</b> • Clients</>}>
      <div className="page-head">
        <h1>Clients & Billing Companies</h1>
        <span className="sub">Clients are the companies you build for. Vendors are managed separately under Vendors.</span>
        <div className="actions">
          <input className="input" style={{ width: 200 }} placeholder="Search…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          {can('create') && <button className="btn primary" onClick={openCreate}>+ Add {tab === 'clients' ? 'Client' : 'Billing Company'}</button>}
        </div>
      </div>

      <div className="tabs">
        {TABS.filter((t) => hasPerm(user, t.perm[0], t.perm[1])).map((t) => (
          <button key={t.key} className={tab === t.key ? 'on' : ''} onClick={() => { setTab(t.key); setPage(1); }}>
            {t.label} <span className="muted">({t.key === 'clients' ? clients.length : companies.length} shown)</span>
          </button>
        ))}
      </div>

      <div className="card">
        <div className="table-wrap">
          {tab === 'clients' && (
            <table className="tbl">
              <thead><tr><th>Name</th><th>Location</th><th>Username</th><th>Email</th><th>Phone</th><th>GSTIN</th><th>Billing Companies</th><th style={{ width: 130 }}></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="strong">{r.name}</td>
                    <td>{options.location.find((o) => String(o.id) === String(r.location_id))?.label || '—'}</td>
                    <td className="mono">{r.login_user?.username || '—'}</td>
                    <td>{r.email || '—'}</td><td>{r.phone || '—'}</td><td className="mono">{r.gstin || '—'}</td>
                    <td>{r.billing_companies_count ?? 0}</td>
                    <td><div className="flex" style={{ gap: 5 }}>
                      {can('edit') && <button className="btn xs icon-action" aria-label="Edit client" title="Edit client" onClick={() => setModal({ kind: 'clients', ...r, location_id: r.location_id || '', username: r.login_user?.username || '', password: '', hasLogin: !!r.login_user })}><IcEdit /></button>}
                      {can('delete') && <button className="btn xs danger icon-action" aria-label="Delete client" title="Delete client" onClick={() => del(r)}><IcTrash /></button>}
                    </div></td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={8}><div className="empty">No clients yet</div></td></tr>}
              </tbody>
            </table>
          )}
          {tab === 'billing-companies' && (
            <table className="tbl">
              <thead><tr><th>Name</th><th>Client</th><th>Username</th><th>Email</th><th>Phone</th><th>GSTIN</th><th style={{ width: 130 }}></th></tr></thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td className="strong">{r.name}</td><td>{r.client?.name || '—'}</td><td className="mono">{r.login_user?.username || '—'}</td><td>{r.email || '—'}</td><td>{r.phone || '—'}</td><td className="mono">{r.gstin || '—'}</td>
                    <td><div className="flex" style={{ gap: 5 }}>
                      {can('edit') && <button className="btn xs icon-action" aria-label="Edit billing company" title="Edit billing company" onClick={() => setModal({ kind: 'billing-companies', ...r, client_id: r.client_id || '', username: r.login_user?.username || '', password: '', hasLogin: !!r.login_user })}><IcEdit /></button>}
                      {can('delete') && <button className="btn xs danger icon-action" aria-label="Delete billing company" title="Delete billing company" onClick={() => del(r)}><IcTrash /></button>}
                    </div></td>
                  </tr>
                ))}
                {rows.length === 0 && <tr><td colSpan={7}><div className="empty">No billing companies yet</div></td></tr>}
              </tbody>
            </table>
          )}
        </div>
        <PaginationControls meta={activeMeta} itemCount={rows.length} onPageChange={setPage} />
      </div>

      {modal && (
        <Modal title={modal.id ? `Edit ${modal.name}` : `Add ${modal.kind === 'clients' ? 'Client' : 'Billing Company'}`} onClose={() => setModal(null)}
          footer={<><button className="btn" onClick={() => setModal(null)}>Cancel</button><button className="btn primary" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : 'Save'}</button></>}>
          <div className="form-grid">
            <div className="field span-2"><label>Name *</label><input className="input" value={modal.name} onChange={(e) => setModal({ ...modal, name: e.target.value })} /></div>
            {modal.kind === 'clients' && (
              <div className="field"><label>Location</label>
                <AddableSelect value={modal.location_id || ''} options={options.location} addType="location" addTitle="Add location"
                  placeholder="— Select location —"
                  onChange={(v) => setModal({ ...modal, location_id: v || null })} />
              </div>
            )}
            {modal.kind === 'billing-companies' && (
              <div className="field"><label>Client</label>
                <SearchableSelect className="input" value={modal.client_id} onChange={(e) => setModal({ ...modal, client_id: e.target.value })}>
                  <option value="">— None —</option>
                  {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </SearchableSelect>
              </div>
            )}
            <div className="field"><label>Email</label><input className="input" type="email" value={modal.email || ''} onChange={(e) => setModal({ ...modal, email: e.target.value })} /></div>
            <div className="field"><label>Phone</label><input className="input" value={modal.phone || ''} onChange={(e) => setModal({ ...modal, phone: e.target.value })} /></div>
            <div className="field"><label>GSTIN</label><input className="input" value={modal.gstin || ''} onChange={(e) => setModal({ ...modal, gstin: e.target.value })} /></div>
            <div className="field span-full"><label>Address</label><input className="input" value={modal.address || ''} onChange={(e) => setModal({ ...modal, address: e.target.value })} /></div>
            <div className="field span-full"><div className="divider" style={{ margin: '4px 0' }} /><b style={{ fontSize: 13 }}>{modal.hasLogin ? 'Login account' : 'Login account (optional)'}</b><div className="hint">{modal.hasLogin ? 'Passwords are encrypted and cannot be viewed. Enter a new password only to reset it.' : `Creates a user who can log in as ${modal.kind === 'clients' ? 'client' : 'billing company'}`}</div></div>
            <div className="field"><label>Username</label><input className="input" value={modal.username || ''} onChange={(e) => setModal({ ...modal, username: e.target.value })} /></div>
            <div className="field"><label>{modal.hasLogin ? 'New password (leave blank to keep)' : 'Password'}</label><input className="input" type="password" value={modal.password || ''} onChange={(e) => setModal({ ...modal, password: e.target.value })} /></div>
          </div>
        </Modal>
      )}
    </AppShell>
  );
}
