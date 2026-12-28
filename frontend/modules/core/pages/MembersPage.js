'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { Fragment, useEffect, useState, useCallback } from 'react';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import Modal from '@/components/Modal';
import { apiGet, apiPost, apiPostForm, apiPut, apiDelete } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { confirmAction, promptText } from '@/lib/sweet-alert';
import { IcCheck, IcEdit, IcPlus, IcTrash, IcX } from '@/components/Icons';
import { useExpandableRows, RowToggle } from '@/components/DataTableControls';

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
  const [orgLoaded, setOrgLoaded] = useState(false);
  const [orgModal, setOrgModal] = useState(false);
  const [newDepartment, setNewDepartment] = useState('');
  const [newDesignation, setNewDesignation] = useState('');
  const [orgEdit, setOrgEdit] = useState(null); // { kind: 'department'|'designation', id, name }
  const [modal, setModal] = useState(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('team');
  const rowExp = useExpandableRows();

  const can = (a) => hasPerm(user, 'members', a);

  const loadOrg = useCallback(async (force = false) => {
    if (orgLoaded && !force) return;
    try {
      const [r, d, g] = await Promise.all([
        apiGet('/roles?compact=1', { silent: true, fresh: force }),
        apiGet('/departments', { silent: true, fresh: force }),
        apiGet('/designations', { silent: true, fresh: force }),
      ]);
      setRoles(r);
      setDepartments(d);
      setDesignations(g);
      setOrgLoaded(true);
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [orgLoaded, toast]);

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
  // Lazy-load roles/departments/designations only when a modal opens (keeps /members instant).
  useEffect(() => {
    if (modal || orgModal) loadOrg(false);
  }, [modal, orgModal, loadOrg]);

  const save = async () => {
    setBusy(true);
    try {
      if (modal.signatureFile) {
        const fd = new FormData();
        Object.entries(modal).forEach(([k, v]) => {
          if (['signatureFile', 'signaturePreview', 'signature_url', 'role', 'department', 'designation', 'vendor', 'client'].includes(k)) return;
          if (k === 'password' && modal.id && !v) return;
          if (v === null || v === undefined || v === '') return;
          fd.append(k, typeof v === 'boolean' ? (v ? '1' : '0') : String(v));
        });
        fd.append('signature', modal.signatureFile);
        if (modal.id) {
          fd.append('_method', 'PUT');
          await apiPostForm(`/users/${modal.id}`, fd);
        } else {
          await apiPostForm('/users', fd);
        }
      } else {
        const payload = { ...modal };
        delete payload.signatureFile;
        delete payload.signaturePreview;
        delete payload.signature_url;
        if (modal.id) { if (!payload.password) delete payload.password; await apiPut(`/users/${modal.id}`, payload); }
        else await apiPost('/users', payload);
      }
      toast(modal.id ? 'Member updated' : 'Member created');
      setModal(null); await Promise.all([load(), loadOrg(true)]);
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

  const saveOrgEdit = async () => {
    if (!orgEdit || !orgEdit.name.trim()) return;
    const base = orgEdit.kind === 'department' ? 'departments' : 'designations';
    try {
      const row = await apiPut(`/${base}/${orgEdit.id}`, { name: orgEdit.name.trim() });
      if (orgEdit.kind === 'department') {
        setDepartments((prev) => prev.map((x) => (x.id === row.id ? row : x)).sort((a, b) => a.name.localeCompare(b.name)));
      } else {
        setDesignations((prev) => prev.map((x) => (x.id === row.id ? row : x)).sort((a, b) => a.name.localeCompare(b.name)));
      }
      toast(`${orgEdit.kind === 'department' ? 'Department' : 'Designation'} updated`);
      setOrgEdit(null);
      await load();
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const deleteOrgOption = async (kind, item) => {
    if ((item.members_count || 0) > 0) {
      toast(`Cannot delete "${item.name}" — assigned to ${item.members_count} member${item.members_count === 1 ? '' : 's'}.`, 'err');
      return;
    }
    if (!(await confirmAction(`Delete ${kind} "${item.name}"?`, { confirmText: 'Delete', danger: true }))) return;
    const base = kind === 'department' ? 'departments' : 'designations';
    try {
      await apiDelete(`/${base}/${item.id}`);
      if (kind === 'department') setDepartments((prev) => prev.filter((x) => x.id !== item.id));
      else setDesignations((prev) => prev.filter((x) => x.id !== item.id));
      toast(`${kind === 'department' ? 'Department' : 'Designation'} deleted`);
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const del = async (u) => {
    if (!(await confirmAction(`Delete ${u.name}? Their login will stop working.`, { confirmText: 'Delete', danger: true }))) return;
    try { await apiDelete(`/users/${u.id}`); toast('Deleted'); await Promise.all([load(), loadOrg(true)]); } catch (e) { toast(errMsg(e), 'err'); }
  };

  return (
    <AppShell title="Members" crumbs={<><b>Home</b> • Members</>}>
      <div className="page-head">
        <h1>Team Members</h1>
        <span className="sub">Each member gets a role, login and permissions</span>
        <div className="actions">
          <input className="input" style={{ width: 200 }} placeholder="Search name / email…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <SearchableSelect className="input" style={{ width: 170 }} value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}>
            <option value="team">Team (Emp &amp; Admin)</option>
            <option value="employee">Employee</option>
            <option value="admin">Admin</option>
            <option value="vendor">Vendor</option>
            <option value="client">Client</option>
            <option value="billing_company">Billing Co.</option>
            <option value="all">All accounts</option>
          </SearchableSelect>
          {(user?.is_admin || can('departments')) && <button className="btn" onClick={()=>setOrgModal(true)}>Departments &amp; Designations</button>}
          {can('create') && <button className="btn primary" onClick={() => setModal({ name: '', role_id: '', department_id:'', designation_id:'', email: '', phone: '', username: '', password: '', user_type: 'employee', can_instance_debit: false })}>+ Add Employee</button>}
        </div>
      </div>

      <div className="card">
        <div className="table-wrap">
          <table className="tbl responsive-tbl">
            <thead>
              <tr>
                <th>Name</th>
                <th className="col-extra">Role</th>
                <th className="col-extra">Dept / Desig</th>
                <th className="col-extra">Type</th>
                <th className="col-extra">Contact</th>
                <th className="col-extra">Username</th>
                <th className="num">Status</th>
                <th className="col-extra" style={{ width: 88 }}></th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const open = rowExp.isOpen(u.id);
                const statusBadge = u.is_active ? <span className="pill green">Active</span> : <span className="pill red">Inactive</span>;
                const actionsEl = (
                  <div className="flex" style={{ gap: 5, justifyContent: 'flex-end' }}>
                    {can('edit') && <button className="btn xs icon-action" aria-label="Edit member" title="Edit member" onClick={() => setModal({ ...u, role_id: u.role_id || '', password: '' })}><IcEdit /></button>}
                    {can('delete') && u.id !== user?.id && <button className="btn xs danger icon-action" aria-label="Delete member" title="Delete member" onClick={() => del(u)}><IcTrash /></button>}
                  </div>
                );
                return (
                  <Fragment key={u.id}>
                    <tr className={open ? 'row-expanded' : undefined}>
                      <td className="strong">
                        <div className="row-primary-cell">
                          <RowToggle open={open} onClick={() => rowExp.toggle(u.id)} label={u.name} />
                          <span className="row-primary-link">
                            {u.name}
                            {u.id === user?.id && user && <span className="pill blue" style={{ marginLeft: 6 }}>you</span>}
                          </span>
                        </div>
                      </td>
                      <td className="col-extra">{u.role?.name || <span className="muted">—</span>}</td>
                      <td className="col-extra">
                        <div>{u.department || <span className="muted">—</span>}</div>
                        {u.designation && <div className="muted" style={{ fontSize: 11.5 }}>{u.designation}</div>}
                      </td>
                      <td className="col-extra"><span className={`pill ${TYPE_PILL[u.user_type] || 'gray'}`}>{u.user_type.replace('_', ' ')}</span></td>
                      <td className="col-extra">
                        <div>{u.email || <span className="muted">—</span>}</div>
                        {u.phone && <div className="muted" style={{ fontSize: 11.5 }}>{u.phone}</div>}
                      </td>
                      <td className="mono col-extra">{u.username}</td>
                      <td className="num">{statusBadge}</td>
                      <td className="col-extra">{actionsEl}</td>
                    </tr>
                    {open && (
                      <tr className="row-detail">
                        <td colSpan={8}>
                          <div className="row-detail-grid">
                            <div className="row-detail-item"><span>Role</span><b>{u.role?.name || '—'}</b></div>
                            <div className="row-detail-item"><span>Type</span><span className={`pill ${TYPE_PILL[u.user_type] || 'gray'}`}>{u.user_type.replace('_', ' ')}</span></div>
                            <div className="row-detail-item"><span>Department</span><b>{u.department || '—'}</b></div>
                            <div className="row-detail-item"><span>Designation</span><b>{u.designation || '—'}</b></div>
                            <div className="row-detail-item"><span>Email</span><b>{u.email || '—'}</b></div>
                            <div className="row-detail-item"><span>Phone</span><b>{u.phone || '—'}</b></div>
                            <div className="row-detail-item"><span>Username</span><b className="mono">{u.username}</b></div>
                            <div className="row-detail-item"><span>Actions</span>{actionsEl}</div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              {users.length === 0 && <tr><td colSpan={8}><div className="empty">No members found</div></td></tr>}
            </tbody>
          </table>
        </div>
        <PaginationControls meta={meta} itemCount={users.length} onPageChange={setPage} />
      </div>

      {orgModal && (
        <Modal title="Departments & Designations" size="lg" onClose={() => { setOrgModal(false); setOrgEdit(null); }} footer={<button className="btn" onClick={() => { setOrgModal(false); setOrgEdit(null); }}>Done</button>}>
          <div className="form-grid">
            {[['department', 'Departments', departments, newDepartment, setNewDepartment, 'e.g. Finance'], ['designation', 'Designations', designations, newDesignation, setNewDesignation, 'e.g. Site Engineer']].map(([kind, title, list, value, setValue, placeholder]) => (
              <div key={kind} className="field">
                <label>{title}</label>
                <div className="flex" style={{ gap: 6, marginBottom: 8 }}>
                  <input className="input sm" value={value} onChange={(e) => setValue(e.target.value)} placeholder={placeholder} onKeyDown={(e) => e.key === 'Enter' && addOrgOption(kind, value)} />
                  <button className="btn sm primary" type="button" disabled={!value.trim()} onClick={() => addOrgOption(kind, value)}>Add</button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 260, overflowY: 'auto' }}>
                  {list.map((item) => {
                    const isEditing = orgEdit?.kind === kind && orgEdit?.id === item.id;
                    const used = Number(item.members_count || 0) > 0;
                    return (
                      <div key={item.id} className="flex-between" style={{ gap: 8, padding: '7px 10px', border: '1px solid var(--border)', borderRadius: 8, background: 'var(--surface-subtle)' }}>
                        {isEditing ? (
                          <input className="input sm" autoFocus value={orgEdit.name} onChange={(e) => setOrgEdit({ ...orgEdit, name: e.target.value })}
                            onKeyDown={(e) => { if (e.key === 'Enter') saveOrgEdit(); if (e.key === 'Escape') setOrgEdit(null); }} />
                        ) : (
                          <div style={{ minWidth: 0, flex: 1 }}>
                            <div className="strong" style={{ fontSize: 13, overflowWrap: 'anywhere' }}>{item.name}</div>
                            {used && <div className="muted" style={{ fontSize: 11 }}>{item.members_count} member{item.members_count === 1 ? '' : 's'} assigned</div>}
                          </div>
                        )}
                        <div className="flex" style={{ gap: 4, flex: '0 0 auto' }}>
                          {isEditing ? (
                            <>
                              <button type="button" className="btn xs primary icon-action" title="Save" aria-label="Save" onClick={saveOrgEdit}><IcCheck /></button>
                              <button type="button" className="btn xs icon-action" title="Cancel" aria-label="Cancel" onClick={() => setOrgEdit(null)}><IcX /></button>
                            </>
                          ) : (
                            <>
                              <button type="button" className="btn xs icon-action" title={`Edit ${kind}`} aria-label={`Edit ${item.name}`} onClick={() => setOrgEdit({ kind, id: item.id, name: item.name })}><IcEdit /></button>
                              <button type="button" className="btn xs danger icon-action" disabled={used}
                                title={used ? `Assigned to ${item.members_count} member${item.members_count === 1 ? '' : 's'} — cannot delete` : `Delete ${kind}`}
                                aria-label={`Delete ${item.name}`} onClick={() => deleteOrgOption(kind, item)}><IcTrash /></button>
                            </>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  {list.length === 0 && <div className="muted" style={{ fontSize: 12.5, padding: '8px 0' }}>No {title.toLowerCase()} yet.</div>}
                </div>
              </div>
            ))}
          </div>
        </Modal>
      )}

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
            <div className="field span-2">
              <label>Signature Image (used on Top Sheet approval)</label>
              <div className="flex" style={{ gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  className="input sm"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  style={{ flex: '1 1 200px' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0] || null;
                    setModal((prev) => ({
                      ...prev,
                      signatureFile: file,
                      signaturePreview: file ? URL.createObjectURL(file) : null,
                    }));
                  }}
                />
                {(modal.signaturePreview || modal.signature_url) && (
                  <img
                    src={modal.signaturePreview || modal.signature_url}
                    alt="Member signature preview"
                    style={{ height: 42, maxWidth: 140, objectFit: 'contain', background: '#fff', padding: 4, borderRadius: 6, border: '1px solid var(--border)' }}
                  />
                )}
              </div>
              <div className="hint">Transparent PNG recommended (max 2 MB). Appears automatically in the Top Sheet Checked By row when this member approves.</div>
            </div>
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
