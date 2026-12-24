'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import AppShell from '@/components/AppShell';
import PaginationControls from '@/components/PaginationControls';
import Modal from '@/components/Modal';
import { apiGet, apiPost, apiPut, apiPatch, apiDelete } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import AddableSelect from '@/components/AddableSelect';
import { useOptions } from '@/lib/options';
import { confirmAction } from '@/lib/sweet-alert';
import { IcCheckCircle, IcChevron, IcEdit, IcEye, IcEyeOff, IcPlus, IcTrash } from '@/components/Icons';

export default function ProjectsPage() {
  const { user } = useAuth();
  const router = useRouter();
  const toast = useToast();
  const [projects, setProjects] = useState([]);
  const [projectMeta, setProjectMeta] = useState(null);
  const [page, setPage] = useState(1);
  const [subs, setSubs] = useState([]);
  const [subMeta, setSubMeta] = useState(null);
  const [subPage, setSubPage] = useState(1);
  const [clients, setClients] = useState([]);
  const [members, setMembers] = useState([]);
  const [selected, setSelected] = useState(null);
  const [pModal, setPModal] = useState(null); // null | {} | project
  const [sModal, setSModal] = useState(null); // null | {} | subproject
  const [btHeads, setBtHeads] = useState({}); // building_type_id -> [budget_head_id]
  const [setupModal, setSetupModal] = useState(null); // post-tower-create: members + approval sequence
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [codeOptions, setCodeOptions] = useState([]); // tower code suggest list for the subproject form
  const [codeOpen, setCodeOpen] = useState(false);
  const [memberDropdownOpen, setMemberDropdownOpen] = useState(false);
  const [headDropdownOpen, setHeadDropdownOpen] = useState(false);
  const codeRef = useRef(null);
  const memberRef = useRef(null);
  const headRef = useRef(null);
  const options = useOptions();

  const can = (a) => hasPerm(user, 'projects', a);
  const canSub = (a) => hasPerm(user, 'subprojects', a);
  const projectDetailsAllowed = user?.user_type !== 'vendor' && can('view');
  const subprojectDetailsAllowed = user?.user_type !== 'vendor' && canSub('view');
  const projectDetailsUnavailableMessage = user?.user_type === 'vendor'
    ? 'Project details are not available to vendor accounts.'
    : "You don't have permission to view project details.";
  const subprojectDetailsUnavailableMessage = user?.user_type === 'vendor'
    ? 'Tower details are not available to vendor accounts.'
    : "You don't have permission to view tower details.";

  const load = useCallback(async () => {
    try {
      const params = new URLSearchParams({ page: String(page) });
      if (search) params.set('search', search);
      if (!showInactive) params.set('active', '1');
      const result = await apiGet(`/projects?${params}`);
      setProjects(result.data || []);
      setProjectMeta(result);
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [page, search, showInactive, toast]);

  const loadSubs = useCallback(async (pid, requestedPage = subPage) => {
    try {
      const result = await apiGet(`/subprojects?project_id=${pid}&page=${requestedPage}`);
      setSubs(result.data || []);
      setSubMeta(result);
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [subPage, toast]);

  useEffect(() => { load(); }, [load]);

  // Close code and member dropdowns on outside click.
  useEffect(() => {
    const h = (ev) => {
      if (codeRef.current && !codeRef.current.contains(ev.target)) setCodeOpen(false);
      if (memberRef.current && !memberRef.current.contains(ev.target)) setMemberDropdownOpen(false);
      if (headRef.current && !headRef.current.contains(ev.target)) setHeadDropdownOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  // Load the code suggestions for the selected project whenever the tower form opens.
  useEffect(() => {
    if (!sModal || !selected?.id) { setCodeOptions([]); return; }
    let on = true;
    apiGet(`/subprojects/code-options?project_id=${selected.id}${sModal.code ? `&q=${encodeURIComponent(sModal.code)}` : ''}`)
      .then((d) => { if (on) setCodeOptions(d.codes || []); }).catch(() => {});
    return () => { on = false; };
  }, [sModal?.code, sModal?.id, selected?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const openProject = async (p) => {
    if (!projectDetailsAllowed) {
      toast(projectDetailsUnavailableMessage, 'err');
      return;
    }
    setSelected(p);
    setSubPage(1);
    await loadSubs(p.id, 1);
  };

  const openProjectModal = async (project = null) => {
    try {
      const result = await apiGet('/clients?page=1&per_page=100');
      const clientOptions = [...(result.data || [])];
      if (project?.client && !clientOptions.some((client) => Number(client.id) === Number(project.client.id))) {
        clientOptions.push(project.client);
      }
      setClients(clientOptions);
      let mapping = btHeads;
      try { mapping = (await apiGet('/settings/building-type-heads')) || {}; setBtHeads(mapping); } catch { /* settings module may be off */ }
      setPModal(project ? {
        ...project,
        building_type_id: project.building_type_id || '',
        construction_type_id: project.construction_type_id || '',
        budget_head_ids: (project.budget_head_ids || []).map(Number),
      } : {
        name: '', short_code: '', location: '', location_id: '',
        building_type_id: '', construction_type_id: '', budget_head_ids: [],
        client_id: clientOptions[0]?.id || '',
      });
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const openSubprojectModal = async () => {
    try {
      const result = await apiGet('/users?page=1&per_page=100');
      setMembers(result.data || []);
      try { setBtHeads((await apiGet('/settings/building-type-heads')) || {}); } catch {}
      setMemberDropdownOpen(false);
      setHeadDropdownOpen(false);
      setSModal({ project_id: selected.id, name: '', code: selected.short_code || '', location: selected.location || '', building_type_id: '', construction_type_id: '', budget_head_ids: [], head_search: '', member_ids: [], member_search: '', copy_to_subproject_ids: [] });
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const saveProject = async () => {
    setBusy(true);
    try {
      if (pModal.id) await apiPut(`/projects/${pModal.id}`, pModal);
      else await apiPost('/projects', pModal);
      toast(pModal.id ? 'Project updated' : 'Project created');
      setPModal(null); await load();
      if (selected?.id === pModal.id) setSelected({ ...selected, ...pModal });
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const saveSub = async () => {
    if (!sModal.name?.trim()) { toast('Enter a tower / subproject name.', 'err'); return; }
    const projectId = Number(sModal.project_id || selected?.id);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      toast('Select a project first.', 'err');
      return;
    }
    setBusy(true);
    try {
      const payload = {
        project_id: projectId,
        name: sModal.name.trim(),
        code: sModal.code?.trim() || null,
        location: sModal.location?.trim() || null,
        building_type_id: sModal.building_type_id ? Number(sModal.building_type_id) : null,
        construction_type_id: sModal.construction_type_id ? Number(sModal.construction_type_id) : null,
        budget_head_ids: [...new Set((sModal.budget_head_ids || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))],
        member_ids: [...new Set((sModal.member_ids || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))],
        copy_to_subproject_ids: [...new Set((sModal.copy_to_subproject_ids || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))],
      };
      let savedSub = null;
      if (sModal.id) savedSub = await apiPut(`/subprojects/${sModal.id}`, payload);
      else savedSub = await apiPost('/subprojects', payload);
      const nextCount = Math.max(0, Number(selected.subprojects_count || 0) + (sModal.id ? 0 : 1));
      setProjects((current) => current.map((project) => Number(project.id) === Number(selected.id)
        ? { ...project, subprojects_count: nextCount }
        : project));
      setSelected((current) => current?.id && Number(current.id) === Number(selected.id)
        ? { ...current, subprojects_count: nextCount }
        : current);
      const wasCreate = !sModal.id;
      toast(wasCreate ? 'Tower created' : 'Tower updated');
      const targetPage = wasCreate ? 1 : subPage;
      if (wasCreate) setSubPage(1);
      setSModal(null); setMemberDropdownOpen(false); await loadSubs(selected.id, targetPage);
      if (wasCreate && savedSub?.id) {
        setSetupModal({
          subproject: savedSub,
          member_ids: (savedSub.members || []).map((m) => Number(m.id)),
          approval_required: true,
          levels: [{ user_id: '', designation: '', time_limit: 1, time_unit: 'days' }],
        });
      }
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  /** Deactivate / reactivate — the safe alternative to delete (item 5). */
  const toggleActive = async (type, row) => {
    const next = !(row.is_active !== false);
    try {
      await apiPatch(`/${type}/${row.id}/active`, { is_active: next });
      toast(next ? 'Reactivated' : 'Deactivated — data is kept, record is hidden from pickers');
      if (type === 'projects') { await load(); if (selected?.id === row.id) setSelected({ ...selected, is_active: next }); }
      else await loadSubs(selected.id);
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  /** Delete is only possible for unused records — the API answers 422 with the usage summary. */
  const del = async (type, id) => {
    if (!(await confirmAction('Delete this item? This cannot be undone.', { confirmText: 'Delete', danger: true }))) return;
    try {
      await apiDelete(`/${type}/${id}`);
      toast('Deleted');
      if (type === 'projects') { await load(); if (selected?.id === id) { setSelected(null); setSubs([]); setSubMeta(null); } }
      else {
        const nextCount = Math.max(0, Number(selected.subprojects_count || 0) - 1);
        setProjects((current) => current.map((project) => Number(project.id) === Number(selected.id)
          ? { ...project, subprojects_count: nextCount }
          : project));
        setSelected((current) => current ? { ...current, subprojects_count: nextCount } : current);
        const targetPage = subs.length === 1 && subPage > 1 ? subPage - 1 : subPage;
        if (targetPage !== subPage) setSubPage(targetPage);
        await loadSubs(selected.id, targetPage);
      }
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const selectedMemberIds = (sModal?.member_ids || []).map(Number);
  const assignableMembers = members.filter((member) =>
    ['employee', 'admin'].includes(member.user_type) || selectedMemberIds.includes(Number(member.id)));
  const memberSearch = String(sModal?.member_search || '').trim().toLowerCase();
  const filteredMembers = assignableMembers.filter((member) => String(member.name || '').toLowerCase().includes(memberSearch));
  const selectedMembers = assignableMembers.filter((member) => selectedMemberIds.includes(Number(member.id)));
  const saveSetup = async () => {
    if (!setupModal?.subproject?.id) return;
    setBusy(true);
    try {
      const sub = setupModal.subproject;
      await apiPut(`/subprojects/${sub.id}`, {
        name: sub.name,
        code: sub.code || null,
        location: sub.location || null,
        member_ids: [...new Set((setupModal.member_ids || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))],
      });
      if (hasPerm(user, 'approval_flows', 'manage')) {
        const required = !!setupModal.approval_required;
        const cleanLevels = required
          ? (setupModal.levels || []).filter((l) => l.user_id).map((l) => ({
              user_id: Number(l.user_id),
              designation: l.designation || '',
              time_limit: Math.max(1, Number(l.time_limit) || 1),
              time_unit: l.time_unit || 'days',
            }))
          : [];
        if (required && cleanLevels.length === 0) {
          toast('Add at least one approver or choose "Approval not required (skip)".', 'err');
          setBusy(false);
          return;
        }
        await apiPost('/approval-flows', {
          project_id: Number(sub.project_id || selected?.id),
          subproject_id: Number(sub.id),
          approval_required: required,
          levels: cleanLevels,
        });
      }
      toast('Tower setup saved');
      setSetupModal(null);
      await loadSubs(selected.id, 1);
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const toggleProjectHead = (headId) => {
    const id = Number(headId);
    const cur = (pModal.budget_head_ids || []).map(Number);
    setPModal({ ...pModal, budget_head_ids: cur.includes(id) ? cur.filter((x) => x !== id) : [...cur, id] });
  };

  const toggleMember = (memberId, checked) => {
    const selectedIds = new Set((sModal.member_ids || []).map(Number));
    if (checked) selectedIds.add(Number(memberId));
    else selectedIds.delete(Number(memberId));
    setSModal({ ...sModal, member_ids: [...selectedIds] });
  };

  return (
    <AppShell title="Projects" crumbs={<><b>Home</b> • Projects</>}>
      <div className="page-head">
        <h1>Projects &amp; Towers</h1>
        <span className="sub">A project holds towers (subprojects) and their assigned members. {projectDetailsAllowed ? 'Click a project or tower name to open its full details page.' : ''}</span>
        <div className="actions">
          <label className="flex" style={{ gap: 6, fontSize: 12.5, fontWeight: 600, cursor: 'pointer' }}>
            <input type="checkbox" className="check" checked={showInactive} onChange={(e) => { setShowInactive(e.target.checked); setPage(1); }} /> Show inactive
          </label>
          <input className="input" style={{ width: 200 }} placeholder="Search projects…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          {can('create') && <button className="btn primary" onClick={() => openProjectModal()}>+ New Project</button>}
        </div>
      </div>

      <div className="split-layout">
        <div className="card">
          <div className="card-pad" style={{ paddingBottom: 8 }}>
            <h3 className="card-title">Projects</h3>
            <div className="card-sub">{projects.length} shown{projectMeta?.has_more_pages ? ' · more available' : ''}</div>
          </div>
          <div>
            {projects.map((p) => (
              <div key={p.id} onClick={() => openProject(p)} style={{
                padding: '12px 18px', borderTop: '1px solid var(--border)', cursor: 'pointer',
                background: selected?.id === p.id ? 'var(--primary-soft)' : 'transparent',
                opacity: p.is_active === false ? 0.55 : 1,
              }}>
                <div className="flex-between">
                  {projectDetailsAllowed
                    ? <Link className="hl-link" href={`/projects/${p.id}`} onClick={(e) => e.stopPropagation()} style={{ fontSize: 14 }}>{p.name}</Link>
                    : <span className="muted" title={projectDetailsUnavailableMessage} role="button" aria-disabled="true" onClick={(e) => { e.stopPropagation(); toast(projectDetailsUnavailableMessage, 'err'); }} style={{ fontSize: 14, cursor: 'not-allowed' }}>{p.name}</span>}
                  <span className="flex" style={{ gap: 5 }}>
                    {p.is_active === false && <span className="pill red">Inactive</span>}
                    <span className="pill gray mono">{p.short_code}</span>
                  </span>
                </div>
                <div className="muted" style={{ fontSize: 12, marginTop: 3 }}>{p.location || '—'} • {p.subprojects_count} tower{p.subprojects_count !== 1 ? 's' : ''}</div>
                {selected?.id === p.id && (
                  <div className="flex mt8" style={{ gap: 6, flexWrap: 'wrap' }}>
                    <button className="btn xs primary icon-action" aria-label="Open project details" title={projectDetailsAllowed ? 'Open project details' : projectDetailsUnavailableMessage} aria-disabled={!projectDetailsAllowed} style={!projectDetailsAllowed ? { cursor: 'not-allowed' } : undefined} onClick={(e) => { e.stopPropagation(); if (!projectDetailsAllowed) { toast(projectDetailsUnavailableMessage, 'err'); return; } router.push(`/projects/${p.id}`); }}><IcEye /></button>
                    {can('edit') && <button className="btn xs icon-action" aria-label="Edit project" title="Edit project" onClick={(e) => { e.stopPropagation(); openProjectModal(p); }}><IcEdit /></button>}
                    {can('edit') && <button className="btn xs icon-action" aria-label={p.is_active === false ? 'Reactivate project' : 'Deactivate project'} title={p.is_active === false ? 'Reactivate project' : 'Deactivate project'} onClick={(e) => { e.stopPropagation(); toggleActive('projects', p); }}>{p.is_active === false ? <IcCheckCircle /> : <IcEyeOff />}</button>}
                    {can('delete') && <button className="btn xs danger icon-action" aria-label="Delete project" title="Delete project" onClick={(e) => { e.stopPropagation(); del('projects', p.id); }}><IcTrash /></button>}
                  </div>
                )}
              </div>
            ))}
            {projects.length === 0 && <div className="empty">No projects found</div>}
            <PaginationControls meta={projectMeta} itemCount={projects.length} onPageChange={setPage} />
          </div>
        </div>

        <div className="card">
          {!selected ? (
            <div className="empty"><div className="big">🏗️</div>Select a project on the left to manage its towers</div>
          ) : (
            <>
              <div className="card-pad flex-between" style={{ borderBottom: '1px solid var(--border)' }}>
                <div>
                  <h3 className="card-title">
                    {projectDetailsAllowed
                      ? <Link className="hl-link" href={`/projects/${selected.id}`}>{selected.name}</Link>
                      : <span className="muted" title={projectDetailsUnavailableMessage} role="button" aria-disabled="true" onClick={() => toast(projectDetailsUnavailableMessage, 'err')} style={{ cursor: 'not-allowed' }}>{selected.name}</span>}
                    {selected.is_active === false && <span className="pill red" style={{ marginLeft: 8 }}>Inactive</span>}
                  </h3>
                  <div className="card-sub" style={{ margin: 0 }}>{selected.location || 'No location'} • Code {selected.short_code}</div>
                </div>
                <div className="flex" style={{ gap: 6 }}>
                  {projectDetailsAllowed
                    ? <Link className="btn sm icon-action" href={`/projects/${selected.id}`} aria-label="Open project details" title="Open project details"><IcEye /></Link>
                    : <button className="btn sm icon-action" type="button" aria-label="Open project details" title={projectDetailsUnavailableMessage} aria-disabled="true" style={{ cursor: 'not-allowed' }} onClick={() => toast(projectDetailsUnavailableMessage, 'err')}><IcEye /></button>}
                  {canSub('create') && <button type="button" className="btn sm primary icon-action" aria-label="Add tower or subproject" title="Add tower or subproject" onClick={openSubprojectModal}><IcPlus /></button>}
                </div>
              </div>
              <div className="card-pad">
                {subs.length === 0 ? <div className="empty">No towers yet. Add the first tower to this project.</div> : (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: 12 }}>
                    {subs.map((s) => (
                      <div key={s.id} className="card card-pad" style={{ boxShadow: 'none', opacity: s.is_active === false ? 0.6 : 1 }}>
                        <div className="flex-between">
                          {subprojectDetailsAllowed
                            ? <Link className="hl-link" href={`/subprojects/${s.id}`} style={{ fontSize: 15 }}>{s.name}</Link>
                            : <span className="muted" title={subprojectDetailsUnavailableMessage} role="button" aria-disabled="true" onClick={() => toast(subprojectDetailsUnavailableMessage, 'err')} style={{ fontSize: 15, cursor: 'not-allowed' }}>{s.name}</span>}
                          <span className="flex" style={{ gap: 5 }}>
                            {s.is_active === false && <span className="pill red">Inactive</span>}
                            <span className="pill gray mono">{s.code || '—'}</span>
                          </span>
                        </div>
                        <div className="muted" style={{ fontSize: 12, margin: '4px 0 10px' }}>{s.location || '—'}</div>
                        <div style={{ fontSize: 12.5 }}>
                          <span className="muted" style={{ fontWeight: 600 }}>Members: </span>
                          {s.members?.length ? s.members.map((m) => <span key={m.id} className="pill blue" style={{ marginRight: 4, marginBottom: 4 }}>{m.name}</span>) : <span className="muted">None assigned</span>}
                        </div>
                        <div className="flex mt14" style={{ gap: 6, flexWrap: 'wrap' }}>
                          {subprojectDetailsAllowed
                            ? <Link className="btn xs primary icon-action" href={`/subprojects/${s.id}`} aria-label="Open tower details" title="Open tower details"><IcEye /></Link>
                            : <button className="btn xs primary icon-action" type="button" aria-label="Open tower details" title={subprojectDetailsUnavailableMessage} aria-disabled="true" style={{ cursor: 'not-allowed' }} onClick={() => toast(subprojectDetailsUnavailableMessage, 'err')}><IcEye /></button>}
                          {canSub('edit') && <button className="btn xs icon-action" aria-label="Edit tower and members" title="Edit tower and members" onClick={async () => { try { setBtHeads((await apiGet('/settings/building-type-heads')) || {}); } catch {} setMemberDropdownOpen(false); setHeadDropdownOpen(false); setSModal({ id: s.id, name: s.name, code: s.code || '', location: s.location || '', building_type_id: s.building_type_id || '', construction_type_id: s.construction_type_id || '', budget_head_ids: (s.budget_head_ids || []).map(Number), head_search: '', member_ids: s.members.map((m) => m.id), member_search: '', copy_to_subproject_ids: [] }); }}><IcEdit /></button>}
                          {canSub('edit') && <button className="btn xs icon-action" aria-label={s.is_active === false ? 'Reactivate tower' : 'Deactivate tower'} title={s.is_active === false ? 'Reactivate tower' : 'Deactivate tower'} onClick={() => toggleActive('subprojects', s)}>{s.is_active === false ? <IcCheckCircle /> : <IcEyeOff />}</button>}
                          {canSub('delete') && <button className="btn xs danger icon-action" aria-label="Delete tower" title="Delete tower" onClick={() => del('subprojects', s.id)}><IcTrash /></button>}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
                <PaginationControls meta={subMeta} itemCount={subs.length} onPageChange={(nextPage) => {
                  setSubPage(nextPage);
                  loadSubs(selected.id, nextPage);
                }} />
              </div>
            </>
          )}
        </div>
      </div>

      {pModal && (
        <Modal title={pModal.id ? 'Edit Project' : 'New Project'} onClose={() => setPModal(null)}
          footer={<><button className="btn" onClick={() => setPModal(null)}>Cancel</button><button className="btn primary" disabled={busy} onClick={saveProject}>{busy ? <span className="spinner" /> : 'Save'}</button></>}>
          <div className="form-grid">
            <div className="field span-2"><label>Project name</label><input className="input" value={pModal.name} onChange={(e) => setPModal({ ...pModal, name: e.target.value })} placeholder="e.g. KWT Pimpri II" /></div>
            <div className="field"><label>Short code</label><input className="input" value={pModal.short_code} onChange={(e) => setPModal({ ...pModal, short_code: e.target.value.toUpperCase() })} placeholder="e.g. PL1412" /></div>
            <div className="field"><label>Location</label>
              <AddableSelect value={pModal.location_id || ''} options={options.location} addType="location" addTitle="Add location"
                placeholder="— Select location —"
                onChange={(v) => {
                  const m = options.location.find((o) => String(o.id) === String(v));
                  setPModal({ ...pModal, location_id: v || null, location: m?.label || '' });
                }} />
            </div>
            <div className="field"><label>Client</label>
              <SearchableSelect className="input" value={pModal.client_id || ''} onChange={(e) => setPModal({ ...pModal, client_id: e.target.value || null })}>
                <option value="">— None —</option>
                {clients.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </SearchableSelect>
            </div>
            <div className="field span-full"><label>Description</label><textarea className="input" value={pModal.description || ''} onChange={(e) => setPModal({ ...pModal, description: e.target.value })} /></div>
          </div>
        </Modal>
      )}

      {sModal && (
        <Modal title={sModal.id ? `Edit ${sModal.name}` : `Add Tower to ${selected?.name}`} onClose={() => { setSModal(null); setCodeOpen(false); setMemberDropdownOpen(false); }}
          footer={<><button className="btn" onClick={() => setSModal(null)}>Cancel</button><button className="btn primary" disabled={busy} onClick={saveSub}>{busy ? <span className="spinner" /> : 'Save'}</button></>}>
          <div className="form-grid">
            <div className="field span-2"><label>Tower / Subproject name *</label><input className="input" required maxLength={255} value={sModal.name} onChange={(e) => setSModal({ ...sModal, name: e.target.value })} placeholder="e.g. Tower 4" /></div>
            <div className="field">
              <label>Project code <span className="muted" style={{ fontWeight: 400 }}>(auto-filled, read-only)</span></label>
              <div style={{ position: 'relative' }} ref={codeRef}>
                <input
                  className="input"
                  value={sModal.id ? sModal.code : (selected?.short_code || sModal.code)}
                  readOnly={!sModal.id}
                  maxLength={50}
                  onFocus={() => sModal.id && setCodeOpen(true)}
                  onChange={(e) => { setSModal({ ...sModal, code: e.target.value }); setCodeOpen(true); }}
                  placeholder="Project code"
                  autoComplete="off"
                />
                {codeOpen && sModal.id && (
                  <div className="code-menu">
                    {codeOptions.length === 0 ? (
                      <div className="code-empty">No tower codes yet for {selected?.name} — type to create the first one.</div>
                    ) : codeOptions.map((c) => (
                      <button key={c} type="button" className="code-opt" onClick={() => { setSModal({ ...sModal, code: c }); setCodeOpen(false); }}>{c}</button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <div className="field"><label>Location</label>
              <AddableSelect value={sModal.location} options={options.location} valueKey="label"
                addType="location" addTitle="Add location" placeholder="— Select location —"
                onChange={(v) => setSModal({ ...sModal, location: v })} />
            </div>
            <div className="field"><label>Building type</label>
              <AddableSelect value={sModal.building_type_id || ''} options={options.building_type || []} addType="building_type" addTitle="Add building type"
                placeholder="— Select building type —"
                onChange={(v) => {
                  const mapped = v ? (btHeads[v] || btHeads[Number(v)] || []).map(Number) : [];
                  setSModal({ ...sModal, building_type_id: v || null, budget_head_ids: mapped });
                }} />
            </div>
            <div className="field"><label>Construction type</label>
              <AddableSelect value={sModal.construction_type_id || ''} options={options.construction_type || []} addType="construction_type" addTitle="Add construction type"
                placeholder="— Select construction type —"
                onChange={(v) => setSModal({ ...sModal, construction_type_id: v || null })} />
            </div>
            <div className="field span-full">
              <label>Included budget heads — {(sModal.budget_head_ids || []).length} selected</label>
              {(() => {
                const btId = sModal.building_type_id;
                const mappedIds = btId ? (btHeads[btId] || btHeads[Number(btId)] || []).map(Number) : null;
                const availableHeads = mappedIds ? (options.budget_head || []).filter((h) => mappedIds.includes(Number(h.id))) : (options.budget_head || []);
                const hSearch = String(sModal.head_search || '').trim().toLowerCase();
                const filteredHeads = availableHeads.filter((h) => String(h.label || '').toLowerCase().includes(hSearch));
                const selIds = (sModal.budget_head_ids || []).map(Number);
                const selLabels = availableHeads.filter((h) => selIds.includes(Number(h.id))).map((h) => h.label);
                return (
                  <div ref={headRef}>
                    <button type="button" className="input flex-between" style={{ display: 'flex', alignItems: 'center', textAlign: 'left', cursor: 'pointer' }}
                      aria-expanded={headDropdownOpen} onClick={() => setHeadDropdownOpen((open) => !open)}>
                      <span>{selIds.length ? `${selIds.length} budget head${selIds.length === 1 ? '' : 's'} selected` : btId ? 'Select budget heads for this building type…' : 'Select building type first (or pick heads)…'}</span>
                      <IcChevron style={{ transform: 'rotate(90deg)' }} />
                    </button>
                    {headDropdownOpen && (
                      <div className="member-select-menu" role="group" aria-label="Select budget heads">
                        <input className="input" type="search" placeholder="Search budget heads…" value={sModal.head_search || ''}
                          onChange={(e) => setSModal({ ...sModal, head_search: e.target.value })} />
                        <div className="member-select-options">
                          {filteredHeads.map((h) => (
                            <label key={h.id} className="member-select-option">
                              <input type="checkbox" className="check" checked={selIds.includes(Number(h.id))}
                                onChange={(e) => {
                                  const next = new Set(selIds);
                                  if (e.target.checked) next.add(Number(h.id)); else next.delete(Number(h.id));
                                  setSModal({ ...sModal, budget_head_ids: [...next] });
                                }} />
                              <span>{h.label}</span>
                            </label>
                          ))}
                          {filteredHeads.length === 0 && (
                            <div className="empty">
                              {btId ? 'No budget heads mapped to this building type yet. Map them in Settings → Heads & WBS → Building Type Heads.' : 'No budget heads found'}
                            </div>
                          )}
                        </div>
                        <div className="flex-between mt8">
                          <span className="hint" style={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selLabels.join(', ') || 'None selected'}</span>
                          <div className="flex" style={{ gap: 6 }}>
                            {availableHeads.length > 0 && (
                              <button type="button" className="btn xs" onClick={() => setSModal({ ...sModal, budget_head_ids: selIds.length === availableHeads.length ? [] : availableHeads.map((h) => Number(h.id)) })}>
                                {selIds.length === availableHeads.length ? 'Clear all' : 'Select all'}
                              </button>
                            )}
                            <button type="button" className="btn xs" onClick={() => setHeadDropdownOpen(false)}>Done</button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </div>
            <div className="field span-full">
              <label>Assign members — {selectedMemberIds.length} selected</label>
              <div ref={memberRef}>
                <button type="button" className="input flex-between" style={{ display: 'flex', alignItems: 'center', textAlign: 'left', cursor: 'pointer' }}
                  aria-expanded={memberDropdownOpen} aria-controls="member-options-menu"
                  onClick={() => setMemberDropdownOpen((open) => !open)}>
                  <span>{selectedMemberIds.length ? `${selectedMemberIds.length} members selected` : 'Select members'}</span>
                  <IcChevron style={{ transform: 'rotate(90deg)' }} />
                </button>
                {memberDropdownOpen && (
                  <div className="member-select-menu" id="member-options-menu" role="group" aria-label="Select members">
                    <input className="input" type="search" placeholder="Search members…" value={sModal.member_search || ''}
                      onChange={(e) => setSModal({ ...sModal, member_search: e.target.value })} />
                    <div className="member-select-options">
                      {filteredMembers.map((member) => (
                        <label key={member.id} className="member-select-option">
                          <input type="checkbox" className="check" checked={selectedMemberIds.includes(Number(member.id))}
                            onChange={(e) => toggleMember(member.id, e.target.checked)} />
                          <span>{member.name}<span className="hint"> — {member.role?.name || member.user_type}</span></span>
                        </label>
                      ))}
                      {filteredMembers.length === 0 && <div className="empty">No members found</div>}
                    </div>
                    <div className="flex-between mt8">
                      <span className="hint">{selectedMembers.map((member) => member.name).join(', ') || 'No members selected'}</span>
                      <button type="button" className="btn xs" onClick={() => setMemberDropdownOpen(false)}>Done</button>
                    </div>
                  </div>
                )}
              </div>
            </div>
            {!sModal.id && subs.length > 0 && (
              <div className="field span-full">
                <label>Assign the same members to other towers in this project</label>
                <div className="card" style={{ padding: 10, maxHeight: 130, overflowY: 'auto', boxShadow: 'none' }}>
                  {subs.map((s) => (
                    <label key={s.id} className="flex" style={{ padding: '5px 4px', cursor: 'pointer' }}>
                      <input type="checkbox" className="check" checked={sModal.copy_to_subproject_ids.includes(s.id)}
                        onChange={(e) => setSModal({ ...sModal, copy_to_subproject_ids: e.target.checked ? [...sModal.copy_to_subproject_ids, s.id] : sModal.copy_to_subproject_ids.filter((x) => x !== s.id) })} />
                      <span>{s.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </Modal>
      )}
      {setupModal && (
        <Modal title={`Setup ${setupModal.subproject?.name}: Members & Approval`} onClose={() => setSetupModal(null)}
          footer={<>
            <button className="btn" onClick={() => setSetupModal(null)}>Skip for now</button>
            <button className="btn primary" disabled={busy} onClick={saveSetup}>{busy ? <span className="spinner" /> : 'Save setup'}</button>
          </>}>
          <div className="form-grid">
            <div className="field span-full">
              <label>Members on {setupModal.subproject?.name} ({(setupModal.member_ids || []).length} selected)</label>
              <div className="card" style={{ padding: 10, maxHeight: 150, overflowY: 'auto', boxShadow: 'none', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))', gap: 6 }}>
                {members.filter((m) => ['employee', 'admin'].includes(m.user_type)).map((m) => (
                  <label key={m.id} className="flex" style={{ gap: 7, padding: '3px 4px', cursor: 'pointer', fontSize: 13 }}>
                    <input type="checkbox" className="check" checked={(setupModal.member_ids || []).includes(Number(m.id))}
                      onChange={(e) => {
                        const set = new Set((setupModal.member_ids || []).map(Number));
                        if (e.target.checked) set.add(Number(m.id)); else set.delete(Number(m.id));
                        setSetupModal({ ...setupModal, member_ids: [...set] });
                      }} />
                    <span>{m.name}</span>
                  </label>
                ))}
              </div>
            </div>

            {hasPerm(user, 'approval_flows', 'manage') && (
              <div className="field span-full">
                <label>Bill approval sequence</label>
                <div className="flex" style={{ gap: 16, marginBottom: 10, flexWrap: 'wrap' }}>
                  <label className="flex" style={{ gap: 7, cursor: 'pointer', fontWeight: 600, fontSize: 13.5 }}>
                    <input type="radio" name="setup_approval" checked={!!setupModal.approval_required}
                      onChange={() => setSetupModal({ ...setupModal, approval_required: true })} />
                    <span>Approval required</span>
                  </label>
                  <label className="flex" style={{ gap: 7, cursor: 'pointer', fontWeight: 600, fontSize: 13.5 }}>
                    <input type="radio" name="setup_approval" checked={!setupModal.approval_required}
                      onChange={() => setSetupModal({ ...setupModal, approval_required: false })} />
                    <span>Approval not required (skip)</span>
                  </label>
                </div>

                {!setupModal.approval_required ? (
                  <div className="hint">Bills and abstracts for this tower will be auto-approved without needing an approval sequence.</div>
                ) : (
                  <div>
                    {(setupModal.levels || []).map((lvl, idx) => (
                      <div key={idx} className="flex" style={{ gap: 8, marginBottom: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                        <span className="pill blue" style={{ minWidth: 64, textAlign: 'center' }}>Level {idx + 1}</span>
                        <SearchableSelect className="input" style={{ flex: '1 1 180px' }} value={lvl.user_id}
                          onChange={(e) => setSetupModal({
                            ...setupModal,
                            levels: setupModal.levels.map((l, i) => (i === idx ? { ...l, user_id: e.target.value } : l)),
                          })}>
                          <option value="">Select approver…</option>
                          {members.filter((m) => ['employee', 'admin'].includes(m.user_type)).map((u) => (
                            <option key={u.id} value={u.id}>{u.name}</option>
                          ))}
                        </SearchableSelect>
                        <input className="input" type="number" min="1" style={{ width: 72 }} value={lvl.time_limit}
                          onChange={(e) => setSetupModal({
                            ...setupModal,
                            levels: setupModal.levels.map((l, i) => (i === idx ? { ...l, time_limit: e.target.value } : l)),
                          })} />
                        <SearchableSelect className="input" style={{ width: 92 }} value={lvl.time_unit}
                          onChange={(e) => setSetupModal({
                            ...setupModal,
                            levels: setupModal.levels.map((l, i) => (i === idx ? { ...l, time_unit: e.target.value } : l)),
                          })}>
                          <option value="hours">Hours</option>
                          <option value="days">Days</option>
                        </SearchableSelect>
                        {setupModal.levels.length > 1 && (
                          <button type="button" className="btn xs danger icon-action" title="Remove level"
                            onClick={() => setSetupModal({ ...setupModal, levels: setupModal.levels.filter((_, i) => i !== idx) })}><IcTrash /></button>
                        )}
                      </div>
                    ))}
                    <button type="button" className="btn sm"
                      onClick={() => setSetupModal({ ...setupModal, levels: [...setupModal.levels, { user_id: '', designation: '', time_limit: 1, time_unit: 'days' }] })}>
                      + Add level
                    </button>
                  </div>
                )}
              </div>
            )}
          </div>
        </Modal>
      )}
    </AppShell>
  );
}
