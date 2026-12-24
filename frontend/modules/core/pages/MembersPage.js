'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { useEffect, useState, useCallback } from 'react';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import Modal from '@/components/Modal';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { confirmAction, promptText } from '@/lib/sweet-alert';
import { IcEdit, IcPlus, IcTrash } from '@/components/Icons';

const TYPE_PILL = { admin: 'purple', employee: 'blue', vendor: 'amber', client: 'green', billing_company: 'gray' };

export default function MembersPage() {
  const { user } = useAuth();
  const toast = useToast();
  const [users, setUsers] = useState([]);
  const [meta, setMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [roles, setRoles] = useState([]);
  const [departments, setDepartments] = useState([]);
  const [designations, setDesignations] = useState([]);
  const [orgModal, setOrgModal] = useState(false);
  const [newDepartment, setNewDepartment] = useState('');
  const [newDesignation, setNewDesignation] = useState('');
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('');

  const can = (a) => hasPerm(user, 'members', a);

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (search) params.set('search', search);
      if (typeFilter) params.set('user_type', typeFilter);
      const result = await apiGet(`/users?${params}`);
      setUsers(result.data || []);
      setMeta(result);
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [page, search, toast, typeFilter]);

  useEffect(() => { load(); }, [load]);
  useEffect(() => {
    Promise.all([apiGet('/roles'), apiGet('/departments'), apiGet('/designations')])
      .then(([r, d, g]) => { setRoles(r); setDepartments(d); setDesignations(g); })
      .catch((e) => toast(errMsg(e), 'err'));
  }, [toast]);

  const save = async () => {
    setBusy(true);
    try {
      const payload = { ...modal };
      if (modal.id) { if (!payload.password) delete payload.password; await apiPut(`/users/${modal.id}`, payload); }
      else await apiPost('/users', payload);
      toast(modal.id ? 'Member updated' : 'Member created');
      setModal(null); await load();
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const addOrgOption = async (kind, label) => {
    const name = label.trim(); if (!name) return;
    try {
      const row = await apiPost(`/${kind === 'department' ? 'departments' : 'designations'}`, { name });
      if (kind === 'department') { setDepartments([...departments, row].sort((a,b)=>a.name.localeCompare(b.name))); setModal(m=>m?{...m,department_id:row.id}:m); setNewDepartment(''); }
      else { setDesignations([...designations, row].sort((a,b)=>a.name.localeCompare(b.name))); setModal(m=>m?{...m,designation_id:row.id}:m); setNewDesignation(''); }
      toast(`${kind==='department'?'Department':'Designation'} added`);
    } catch(e) { toast(errMsg(e),'err'); }
  };

  const del = async (u) => {
    if (!(await confirmAction(`Delete ${u.name}? Their login will stop working.`, { confirmText: 'Delete', danger: true }))) return;
    try { await apiDelete(`/users/${u.id}`); toast('Deleted'); await load(); } catch (e) { toast(errMsg(e), 'err'); }
  };

  return (
    <AppShell title="Members" crumbs={<><b>Home</b> • Members</>}>
      <div className="page-head">
        <h1>Team Members</h1>
        <span className="sub">Each member gets a role, login and permissions</span>
        <div className="actions">
          <input className="input" style={{ width: 200 }} placeholder="Search name / email…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <SearchableSelect className="input" style={{ width: 140 }} value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}>
            <option value="">All types</option>
            <option value="employee">Employee</option>
            <option value="admin">Admin</option>
            <option value="vendor">Vendor</option>
            <option value="client">Client</option>
            <option value="billing_company">Billing Co.</option>
          </SearchableSelect>
          {can('edit') && <button className="btn" onClick={()=>setOrgModal(true)}>Departments &amp; Designations</button>}
          {can('create') && <button className="btn primary" onClick={() => setModal({ name: '', role_id: '', department_id:'', designation_id:'', email: '', phone: '', username: '', password: '', user_type: 'employee', can_instance_debit: false })}>+ Add Employee</button>}
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table className="tbl">
            <thead><tr><th>Name</th><th>Role</th><th>Department</th><th>Designation</th><th>Type</th><th>Email</th><th>Phone</th><th>Username</th><th>Status</th><th style={{ width: 130 }}></th></tr></thead>
            <tbody>
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="strong">{u.name}{u.id === user?.id && user && <span className="pill blue" style={{ marginLeft: 6 }}>you</span>}</td>
                  <td>{u.role?.name || <span className="muted">—</span>}</td>
                  <td>{u.department || <span className="muted">—</span>}</td>
                  <td>{u.designation || <span className="muted">—</span>}</td>
                  <td><span className={`pill ${TYPE_PILL[u.user_type] || 'gray'}`}>{u.user_type.replace('_', ' ')}</span></td>
                  <td>{u.email || <span className="muted">—</span>}</td>
                  <td>{u.phone || <span className="muted">—</span>}</td>
                  <td className="mono">{u.username}</td>
                  <td>{u.is_active ? <span className="pill green">Active</span> : <span className="pill red">Inactive</span>}</td>
                  <td>
                    <div className="flex" style={{ gap: 6 }}>
                      {can('edit') && <button className="btn xs icon-action" aria-label="Edit member" title="Edit member" onClick={() => setModal({ ...u, role_id: u.role_id || '', password: '' })}><IcEdit /></button>}
                      {can('delete') && u.id !== user?.id && <button className="btn xs danger icon-action" aria-label="Delete member" title="Delete member" onClick={() => del(u)}><IcTrash /></button>}
                    </div>
                  </td>
                </tr>
              ))}
              {users.length === 0 && <tr><td colSpan={10}><div className="empty">No members found</div></td></tr>}
            </tbody>
          </table>
        </div>
        <PaginationControls meta={meta} itemCount={users.length} onPageChange={setPage} />
      </div>

      {orgModal && <Modal title="Departments & Designations" onClose={()=>setOrgModal(false)} footer={<button className="btn" onClick={()=>setOrgModal(false)}>Done</button>}>
        <div className="form-grid"><div className="field"><label>Add department</label><div className="flex"><input className="input" value={newDepartment} onChange={e=>setNewDepartment(e.target.value)} placeholder="e.g. Finance"/><button className="btn" type="button" onClick={()=>addOrgOption('department',newDepartment)}>Add</button></div></div><div className="field"><label>Add designation</label><div className="flex"><input className="input" value={newDesignation} onChange={e=>setNewDesignation(e.target.value)} placeholder="e.g. Site Engineer"/><button className="btn" type="button" onClick={()=>addOrgOption('designation',newDesignation)}>Add</button></div></div></div>
        <div className="form-grid mt14"><div><b>Departments</b>{departments.map(d=><div key={d.id} className="hint">{d.name}</div>)}</div><div><b>Designations</b>{designations.map(d=><div key={d.id} className="hint">{d.name}</div>)}</div></div>
      </Modal>}

      {modal && (
        <Modal title={modal.id ? `Edit ${modal.name}` : 'Add Member'} onClose={() => setModal(null)}
          footer={<><button className="btn" onClick={() => setModal(null)}>Cancel</button><button className="btn primary" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : 'Save'}</button></>}>
          <div className="form-grid">
            <div className="field span-2"><label>Full name *</label><input className="input" value={modal.name} onChange={(e) => setModal({ ...modal, name: e.target.value })} /></div>
            <div className="field"><label>Role</label>
              <SearchableSelect className="input" value={modal.role_id || ''} onChange={(e) => setModal({ ...modal, role_id: e.target.value || null })}>
                <option value="">— No role —</option>
                {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
              </SearchableSelect>
            </div>
            <div className="field"><label>User type</label>
              <SearchableSelect className="input" value={modal.user_type} disabled={!!modal.id} onChange={(e) => setModal({ ...modal, user_type: e.target.value })}>
                <option value="employee">Employee</option>
                <option value="admin">Admin</option>
              </SearchableSelect>
            </div>
            {(modal.user_type === 'employee' || modal.user_type === 'admin') && <>
              <div className="field"><label>Department</label><div className="flex"><SearchableSelect className="input" value={modal.department_id||''} onChange={e=>setModal({...modal,department_id:e.target.value||null})}><option value="">— Select department —</option>{departments.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</SearchableSelect><button type="button" className="btn xs icon-action" aria-label="Add department" title="Add department" onClick={async()=>{const n=await promptText('New department name');if(n)addOrgOption('department',n);}}><IcPlus /></button></div></div>
              <div className="field"><label>Designation</label><div className="flex"><SearchableSelect className="input" value={modal.designation_id||''} onChange={e=>setModal({...modal,designation_id:e.target.value||null})}><option value="">— Select designation —</option>{designations.map(d=><option key={d.id} value={d.id}>{d.name}</option>)}</SearchableSelect><button type="button" className="btn xs icon-action" aria-label="Add designation" title="Add designation" onClick={async()=>{const n=await promptText('New designation name');if(n)addOrgOption('designation',n);}}><IcPlus /></button></div></div>
            </>}
            <div className="field"><label>Email</label><input className="input" type="email" value={modal.email || ''} onChange={(e) => setModal({ ...modal, email: e.target.value })} /></div>
            <div className="field"><label>Phone (for SMS / WhatsApp)</label><input className="input" value={modal.phone || ''} onChange={(e) => setModal({ ...modal, phone: e.target.value })} /></div>
            <div className="field"><label>Username *</label><input className="input" value={modal.username || ''} onChange={(e) => setModal({ ...modal, username: e.target.value })} /></div>
            <div className="field"><label>{modal.id ? 'New password (leave blank to keep)' : 'Password *'}</label><input className="input" type="password" value={modal.password || ''} onChange={(e) => setModal({ ...modal, password: e.target.value })} /></div>
            {modal.id && modal.user_type !== 'vendor' && (
              <div className="field"><label>Instance debit privilege</label>
                <SearchableSelect className="input" value={modal.can_instance_debit ? '1' : '0'} onChange={(e) => setModal({ ...modal, can_instance_debit: e.target.value === '1' })}>
                  <option value="0">Not assigned</option><option value="1">Can create assigned instance debits</option>
                </SearchableSelect>
              </div>
            )}
            {modal.id && (
              <div className="field"><label>Account status</label>
                <SearchableSelect className="input" value={modal.is_active ? '1' : '0'} onChange={(e) => setModal({ ...modal, is_active: e.target.value === '1' })}>
                  <option value="1">Active</option><option value="0">Inactive</option>
                </SearchableSelect>
              </div>
            )}
          </div>
          {!modal.id && <p className="hint mt8">Minimum 6 characters. The member logs in with this username and password.</p>}
        </Modal>
      )}
    </AppShell>
  );
}
