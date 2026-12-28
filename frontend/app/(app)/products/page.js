'use client';

import { useCallback, useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import Modal from '@/components/Modal';
import PaginationControls from '@/components/PaginationControls';
import { apiDelete, apiGet, apiPost, apiPut } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { useOptions } from '@/lib/options';
import { confirmAction } from '@/lib/sweet-alert';
import { IcEdit, IcTrash } from '@/components/Icons';

const EMPTY = { name: '', code: '', category: '', unit: '', default_rate: 0, hsn_code: '', is_active: true };

export default function ProductsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const options = useOptions();
  const canCreate = !!(user?.is_admin || hasPerm(user, 'products', 'create'));
  const canEdit = !!(user?.is_admin || hasPerm(user, 'products', 'edit'));
  const canDelete = !!(user?.is_admin || hasPerm(user, 'products', 'delete'));
  const [items, setItems] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (search) params.set('search', search);
      const res = await apiGet(`/products?${params}`);
      setItems(res.data || []);
      setMeta(res);
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [page, search, toast]);

  useEffect(() => { load(); }, [load]);

  const save = async () => {
    if (!modal.name?.trim()) { toast('Enter a product name.', 'err'); return; }
    setBusy(true);
    try {
      const payload = {
        ...modal,
        name: modal.name.trim(),
        code: modal.code?.trim() || null,
        category: modal.category?.trim() || null,
        unit: modal.unit?.trim() || null,
        hsn_code: modal.hsn_code?.trim() || null,
        default_rate: Number(modal.default_rate) || 0,
      };
      if (modal.id) await apiPut(`/products/${modal.id}`, payload);
      else await apiPost('/products', payload);
      toast(modal.id ? 'Product updated' : 'Product added');
      setModal(null);
      await load();
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const del = async (it) => {
    if (!(await confirmAction(`Delete "${it.name}"?`, { confirmText: 'Delete', danger: true }))) return;
    try { await apiDelete(`/products/${it.id}`); toast('Deleted'); await load(); } catch (e) { toast(errMsg(e), 'err'); }
  };

  return (
    <AppShell title="Products" crumbs={<><b>Home</b> • <b>Products</b></>}>
      <div className="page-head">
        <div>
          <h1>Products Catalog</h1>
          <span className="sub">Shared materials and items used across Bidding and Purchase Orders</span>
        </div>
        <div className="actions">
          <input className="input" style={{ width: 220 }} placeholder="Search products…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          {canCreate && <button className="btn primary" onClick={() => setModal({ ...EMPTY })}>+ New Product</button>}
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table className="tbl">
            <thead>
              <tr><th>Code</th><th>Name</th><th>Category</th><th>Unit</th><th className="num">Default Rate</th><th>HSN</th><th>Status</th><th style={{ width: 90 }} /></tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.id}>
                  <td className="mono muted">{it.code || '—'}</td>
                  <td className="strong">{it.name}</td>
                  <td>{it.category || '—'}</td>
                  <td>{it.unit || '—'}</td>
                  <td className="num">{Number(it.default_rate || 0).toLocaleString('en-IN')}</td>
                  <td className="mono muted">{it.hsn_code || '—'}</td>
                  <td><span className={`pill ${it.is_active ? 'green' : 'gray'}`}>{it.is_active ? 'Active' : 'Inactive'}</span></td>
                  <td>
                    <div className="flex" style={{ gap: 5, justifyContent: 'flex-end' }}>
                      {canEdit && <button type="button" className="btn xs icon-action" title="Edit" onClick={() => setModal({ ...it })}><IcEdit /></button>}
                      {canDelete && <button type="button" className="btn xs danger icon-action" title="Delete" onClick={() => del(it)}><IcTrash /></button>}
                    </div>
                  </td>
                </tr>
              ))}
              {items.length === 0 && <tr><td colSpan={8}><div className="empty">No products yet. Add the first product above.</div></td></tr>}
            </tbody>
          </table>
        </div>
        <PaginationControls meta={meta} itemCount={items.length} onPageChange={setPage} />
      </div>

      {modal && (
        <Modal title={modal.id ? 'Edit Product' : 'New Product'} onClose={() => setModal(null)}
          footer={<><button className="btn" onClick={() => setModal(null)}>Cancel</button><button className="btn primary" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : 'Save'}</button></>}>
          <div className="form-grid">
            <div className="field span-2"><label>Product name *</label><input className="input" value={modal.name} onChange={(e) => setModal({ ...modal, name: e.target.value })} placeholder="e.g. TMT Steel Fe500D" /></div>
            <div className="field"><label>Code</label><input className="input" value={modal.code || ''} onChange={(e) => setModal({ ...modal, code: e.target.value })} placeholder="e.g. STL-500D" /></div>
            <div className="field"><label>Category</label><input className="input" value={modal.category || ''} onChange={(e) => setModal({ ...modal, category: e.target.value })} placeholder="e.g. Steel, Cement" /></div>
            <div className="field"><label>Unit</label>
              <select className="input" value={modal.unit || ''} onChange={(e) => setModal({ ...modal, unit: e.target.value })}>
                <option value="">— Select —</option>
                {(options.unit || []).map((u) => <option key={u.id} value={u.label}>{u.label}</option>)}
              </select>
            </div>
            <div className="field"><label>Default rate</label><input className="input" type="number" min="0" step="0.01" value={modal.default_rate ?? 0} onChange={(e) => setModal({ ...modal, default_rate: e.target.value })} /></div>
            <div className="field"><label>HSN code</label><input className="input" value={modal.hsn_code || ''} onChange={(e) => setModal({ ...modal, hsn_code: e.target.value })} /></div>
            <div className="field"><label>Status</label>
              <label className="flex" style={{ gap: 8, marginTop: 8, cursor: 'pointer' }}>
                <input type="checkbox" className="check" checked={modal.is_active !== false} onChange={(e) => setModal({ ...modal, is_active: e.target.checked })} />
                <span>Active</span>
              </label>
            </div>
          </div>
        </Modal>
      )}
    </AppShell>
  );
}
