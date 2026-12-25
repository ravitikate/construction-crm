'use client';
import SearchableSelect from '@/components/SearchableSelect';
import { useCallback, useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import { apiGet, apiPost } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';

const emptyForm = { assigned_user_id: '', vendor_id: '', work_order_id: '', head: '', amount: '', reason: '' };

export default function InstanceDebitsPage() {
  const { user } = useAuth();
  const toast = useToast();
  const canCreate = !!(user?.is_admin || hasPerm(user, 'instance_debits', 'create'));
  const [rows, setRows] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [users, setUsers] = useState([]);
  const [vendors, setVendors] = useState([]);
  const [workOrders, setWorkOrders] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const result = await apiGet(`/instance-debits?page=${page}`);
      setRows(result.data || []);
      setMeta(result);
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [page, toast]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    Promise.all([
      apiGet('/users?page=1&per_page=100'),
      apiGet('/vendors?page=1&per_page=100'),
      apiGet('/work-orders?page=1&per_page=100'),
    ]).then(([userResult, vendorResult, orderResult]) => {
      setUsers(userResult.data || []);
      setVendors(vendorResult.data || []);
      setWorkOrders(orderResult.data || []);
    }).catch((e) => toast(errMsg(e), 'err'));
  }, [toast]);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    try {
      await apiPost('/instance-debits', { ...form, amount: Number(form.amount), work_order_id: form.work_order_id || null });
      toast('One-time debit assigned; it will be added to the assigned employee’s next matching bill action.');
      setForm((current) => ({ ...current, head: '', amount: '', reason: '' }));
      await load();
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  return (
    <AppShell title="Instance Debits">
      <div className="page-head">
        <div><h1>Instance Debits</h1><span className="sub">Assign a one-time debit to a specific employee; it applies to that employee’s next matching bill action.</span></div>
        <button className="btn" onClick={load}>Refresh</button>
      </div>
      {canCreate && (
      <form className="card card-pad mb14" onSubmit={submit}>
        <h3 className="card-title">Assign one-time debit</h3>
        <div className="form-grid">
          <div className="field"><label>Employee *</label><SearchableSelect className="input" required value={form.assigned_user_id} onChange={(e) => setForm({ ...form, assigned_user_id: e.target.value })}><option value="">Choose employee</option>{users.filter((user) => user.user_type !== 'vendor' && user.is_active !== false).map((user) => <option key={user.id} value={user.id}>{user.name} {user.role?.name ? `— ${user.role.name}` : ''}</option>)}</SearchableSelect></div>
          <div className="field"><label>Vendor *</label><SearchableSelect className="input" required value={form.vendor_id} onChange={(e) => setForm({ ...form, vendor_id: e.target.value, work_order_id: '' })}><option value="">Choose vendor</option>{vendors.map((vendor) => <option key={vendor.id} value={vendor.id}>{vendor.name}</option>)}</SearchableSelect></div>
          <div className="field"><label>Work order (optional)</label><SearchableSelect className="input" value={form.work_order_id} onChange={(e) => setForm({ ...form, work_order_id: e.target.value })}><option value="">Any work order for selected vendor</option>{workOrders.filter((order) => !form.vendor_id || String(order.vendor_id) === String(form.vendor_id)).map((order) => <option value={order.id} key={order.id}>{order.order_number}</option>)}</SearchableSelect></div>
          <div className="field"><label>Debit head *</label><input className="input" required maxLength={120} value={form.head} onChange={(e) => setForm({ ...form, head: e.target.value })} /></div>
          <div className="field"><label>Amount (₹) *</label><input className="input" required type="number" min="0.01" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></div>
          <div className="field"><label>Reason</label><input className="input" maxLength={500} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></div>
        </div>
        <div className="actions mt8"><button className="btn primary" disabled={busy}>{busy ? 'Saving…' : 'Assign debit'}</button></div>
      </form>
      )}
      <div className="card table-wrap">
        <table className="tbl">
          <thead><tr><th>Employee</th><th>Vendor / Work order</th><th>Debit head</th><th>Amount</th><th>Status</th><th>Bill applied</th></tr></thead>
          <tbody>
            {rows.map((row) => <tr key={row.id}>
              <td>{row.assigned_user?.name || '—'}</td>
              <td>{row.vendor?.name || '—'}{row.work_order?.order_number && <div className="hint">{row.work_order.order_number}</div>}</td>
              <td>{row.head}<div className="hint">{row.reason}</div></td>
              <td>₹ {Number(row.amount).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</td>
              <td><span className="pill">{row.status}</span></td>
              <td>{row.applied_bill?.abstract_number || '—'}</td>
            </tr>)}
            {!rows.length && <tr><td colSpan={6}><div className="empty">No instance debits yet.</div></td></tr>}
          </tbody>
        </table>
        <PaginationControls meta={meta} itemCount={rows.length} onPageChange={setPage} />
      </div>
    </AppShell>
  );
}
