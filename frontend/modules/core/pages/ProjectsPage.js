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
  const [pErrors, setPErrors] = useState({});
  const [sModal, setSModal] = useState(null); // null | {} | subproject
  const [sErrors, setSErrors] = useState({});
  const [btHeads, setBtHeads] = useState({}); // building_type_id -> [budget_head_id]
  const [btMapModal, setBtMapModal] = useState(null); // null | { buildingTypeId, buildingTypeLabel, headIds, search, error, target }
  const [setupModal, setSetupModal] = useState(null); // post-tower-create: members + approval sequence
  const [setupError, setSetupError] = useState('');
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState('');
  const [showInactive, setShowInactive] = useState(false);
  const [codeOptions, setCodeOptions] = useState([]); // tower code suggest list for the subproject form
  const [codeOpen, setCodeOpen] = useState(false);
  const [memberDropdownOpen, setMemberDropdownOpen] = useState(false);
  const [pHeadDropdownOpen, setPHeadDropdownOpen] = useState(false);
  const [headDropdownOpen, setHeadDropdownOpen] = useState(false);
  const [setupMemberDropdownOpen, setSetupMemberDropdownOpen] = useState(false);
  const codeRef = useRef(null);
  const memberRef = useRef(null);
  const pHeadRef = useRef(null);
  const headRef = useRef(null);
  const setupMemberRef = useRef(null);
  const options = useOptions();

  const can = (a) => hasPerm(user, 'projects', a);
  const canSub = (a) => hasPerm(user, 'subprojects', a);
  const canMapBtHeads = hasPerm(user, 'masters', 'manage') || hasPerm(user, 'permissions', 'manage');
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
      if (pHeadRef.current && !pHeadRef.current.contains(ev.target)) setPHeadDropdownOpen(false);
      if (headRef.current && !headRef.current.contains(ev.target)) setHeadDropdownOpen(false);
      if (setupMemberRef.current && !setupMemberRef.current.contains(ev.target)) setSetupMemberDropdownOpen(false);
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
      setPErrors({});
      setPHeadDropdownOpen(false);
      setPModal(project ? {
        ...project,
        building_type_id: project.building_type_id || '',
        construction_type_id: project.construction_type_id || '',
        budget_head_ids: (project.budget_head_ids || []).map(Number),
        head_search: '',
      } : {
        name: '', short_code: '', location: '', location_id: '',
        building_type_id: '', construction_type_id: '', budget_head_ids: [],
        head_search: '',
        client_id: clientOptions[0]?.id || '',
      });
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const openSubprojectModal = async () => {
    try {
      const result = await apiGet('/users?page=1&per_page=100');
      setMembers(result.data || []);
      let mapping = btHeads;
      try { mapping = (await apiGet('/settings/building-type-heads')) || {}; setBtHeads(mapping); } catch {}
      setMemberDropdownOpen(false);
      setHeadDropdownOpen(false);
      setSErrors({});
      const projBtId = selected?.building_type_id || '';
      const projCtId = selected?.construction_type_id || '';
      const projHeads = (selected?.budget_head_ids || []).map(Number).filter(Boolean);
      const mappedHeads = projHeads.length > 0
        ? projHeads
        : (projBtId ? (mapping[projBtId] || mapping[Number(projBtId)] || []).map(Number) : []);
      setSModal({ project_id: selected.id, name: '', code: selected.short_code || '', location: selected.location || '', building_type_id: projBtId, construction_type_id: projCtId, budget_head_ids: mappedHeads, head_search: '', copy_budget_heads_to_subproject_ids: [], member_ids: [], member_search: '', copy_to_subproject_ids: [] });
    } catch (e) { toast(errMsg(e), 'err'); }
  };

  const clearPError = (...fields) => {
    setPErrors((prev) => {
      if (!fields.some((f) => prev[f])) return prev;
      const next = { ...prev };
      fields.forEach((f) => delete next[f]);
      return next;
    });
  };

  const openBtMapModal = (buildingTypeId, target = 'project') => {
    const btId = Number(buildingTypeId);
    if (!btId) return;
    const btLabel = (options.building_type || []).find((o) => Number(o.id) === btId)?.label || 'Building type';
    const currentMapped = (btHeads[btId] || btHeads[String(btId)] || []).map(Number).filter(Boolean);
    setPHeadDropdownOpen(false);
    setHeadDropdownOpen(false);
    setBtMapModal({
      buildingTypeId: btId,
      buildingTypeLabel: btLabel,
      headIds: currentMapped,
      search: '',
      error: '',
      target,
    });
  };

  const saveBtMap = async () => {
    if (!btMapModal || busy) return;
    if (btMapModal.headIds.length === 0) {
      setBtMapModal((prev) => (prev ? { ...prev, error: 'Select at least one budget head.' } : prev));
      return;
    }
    setBusy(true);
    try {
      const res = await apiPut(`/settings/building-type-heads/${btMapModal.buildingTypeId}`, {
        budget_head_ids: btMapModal.headIds,
      });
      const savedIds = (res.budget_head_ids || btMapModal.headIds).map(Number);
      setBtHeads((prev) => ({ ...prev, [btMapModal.buildingTypeId]: savedIds }));
      if (btMapModal.target === 'project') {
        setPModal((prev) => (prev ? { ...prev, budget_head_ids: savedIds } : prev));
        clearPError('budget_head_ids');
      } else {
        setSModal((prev) => (prev ? { ...prev, budget_head_ids: savedIds } : prev));
        clearSError('budget_head_ids');
      }
      toast(`Budget heads assigned to ${btMapModal.buildingTypeLabel}`);
      setBtMapModal(null);
    } catch (e) {
      const msg = errMsg(e);
      setBtMapModal((prev) => (prev ? { ...prev, error: msg } : prev));
      toast(msg, 'err');
    } finally { setBusy(false); }
  };

  const closeProjectModal = () => {
    setPModal(null);
    setPErrors({});
    setPHeadDropdownOpen(false);
  };

  const saveProject = async () => {
    const cleanHeadIds = [...new Set((pModal.budget_head_ids || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))];
    const nextErrors = {};
    if (!String(pModal.name || '').trim()) nextErrors.name = 'Project name is required.';
    if (!String(pModal.short_code || '').trim()) nextErrors.short_code = 'Short code is required.';
    if (!pModal.building_type_id) nextErrors.building_type_id = 'Building type is required.';
    if (!pModal.construction_type_id) nextErrors.construction_type_id = 'Construction type is required.';
    if (cleanHeadIds.length === 0) nextErrors.budget_head_ids = 'Select at least one budget head.';
    if (Object.keys(nextErrors).length > 0) {
      setPErrors(nextErrors);
      toast(Object.values(nextErrors)[0], 'err');
      return;
    }
    setPErrors({});
    setBusy(true);
    try {
      const payload = {
        ...pModal,
        building_type_id: Number(pModal.building_type_id),
        construction_type_id: Number(pModal.construction_type_id),
        budget_head_ids: cleanHeadIds,
      };
      delete payload.head_search;
      if (pModal.id) await apiPut(`/projects/${pModal.id}`, payload);
      else await apiPost('/projects', payload);
      toast(pModal.id ? 'Project updated' : 'Project created');
      closeProjectModal(); await load();
      if (selected?.id === pModal.id) setSelected({ ...selected, ...payload });
    } catch (e) {
      if (e?.errors && typeof e.errors === 'object') {
        const apiErrors = {};
        Object.entries(e.errors).forEach(([field, messages]) => {
          const key = field.split('.')[0];
          const msg = Array.isArray(messages) ? messages[0] : messages;
          if (msg && !apiErrors[key]) apiErrors[key] = String(msg);
        });
        setPErrors(apiErrors);
      }
      toast(errMsg(e), 'err');
    } finally { setBusy(false); }
  };

  const clearSError = (...fields) => {
    setSErrors((prev) => {
      if (!fields.some((f) => prev[f])) return prev;
      const next = { ...prev };
      fields.forEach((f) => delete next[f]);
      return next;
    });
  };

  const closeSubModal = () => {
    setSModal(null);
    setSErrors({});
    setCodeOpen(false);
    setMemberDropdownOpen(false);
    setHeadDropdownOpen(false);
  };

  const closeSetupModal = () => {
    setSetupModal(null);
    setSetupError('');
    setSetupMemberDropdownOpen(false);
  };

  const saveSub = async () => {
    const cleanHeadIds = [...new Set((sModal.budget_head_ids || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))];
    const effectiveBtId = selected?.building_type_id || sModal.building_type_id;
    const effectiveCtId = selected?.construction_type_id || sModal.construction_type_id;
    const nextErrors = {};
    if (!String(sModal.name || '').trim()) nextErrors.name = 'Tower / subproject name is required.';
    if (!effectiveBtId) nextErrors.building_type_id = 'Building type is required.';
    if (!effectiveCtId) nextErrors.construction_type_id = 'Construction type is required.';
    if (cleanHeadIds.length === 0) nextErrors.budget_head_ids = 'Select at least one budget head.';
    if (Object.keys(nextErrors).length > 0) {
      setSErrors(nextErrors);
      toast(Object.values(nextErrors)[0], 'err');
      return;
    }
    const projectId = Number(sModal.project_id || selected?.id);
    if (!Number.isInteger(projectId) || projectId <= 0) {
      toast('Select a project first.', 'err');
      return;
    }
    setSErrors({});
    setBusy(true);
    try {
      const payload = {
        project_id: projectId,
        name: sModal.name.trim(),
        code: sModal.code?.trim() || null,
        location: sModal.location?.trim() || null,
        building_type_id: Number(effectiveBtId),
        construction_type_id: Number(effectiveCtId),
        budget_head_ids: cleanHeadIds,
        copy_budget_heads_to_subproject_ids: [...new Set((sModal.copy_budget_heads_to_subproject_ids || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))],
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
      closeSubModal(); await loadSubs(selected.id, targetPage);
      if (wasCreate && savedSub?.id) {
        setSetupMemberDropdownOpen(false);
        setSetupError('');
        setSetupModal({
          subproject: savedSub,
          member_ids: (savedSub.members || []).map((m) => Number(m.id)),
          member_search: '',
          approval_required: true,
          levels: [{ user_id: '', designation: '', time_limit: 1, time_unit: 'days' }],
        });
      }
    } catch (e) {
      if (e?.errors && typeof e.errors === 'object') {
        const apiErrors = {};
        Object.entries(e.errors).forEach(([field, messages]) => {
          const key = field.split('.')[0];
          const msg = Array.isArray(messages) ? messages[0] : messages;
          if (msg && !apiErrors[key]) apiErrors[key] = String(msg);
        });
        setSErrors(apiErrors);
      }
      toast(errMsg(e), 'err');
    } finally { setBusy(false); }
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
  const setupSelectedMemberIds = [...new Set((setupModal?.member_ids || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))];
  const setupAssignableMembers = members.filter((member) =>
    ['employee', 'admin'].includes(member.user_type) || setupSelectedMemberIds.includes(Number(member.id)));
  const setupMemberSearch = String(setupModal?.member_search || '').trim().toLowerCase();
  const setupFilteredMembers = setupAssignableMembers.filter((member) => String(member.name || '').toLowerCase().includes(setupMemberSearch));
  const setupSelectedMembers = setupAssignableMembers.filter((member) => setupSelectedMemberIds.includes(Number(member.id)));
  const toggleSetupMember = (memberId, checked) => {
    const selectedIds = new Set(setupSelectedMemberIds);
    if (checked) selectedIds.add(Number(memberId));
    else selectedIds.delete(Number(memberId));
    const nextIds = [...selectedIds];
    setSetupModal((prev) => ({
      ...prev,
      member_ids: nextIds,
      levels: (prev.levels || []).map((lvl) => (
        lvl.user_id && !selectedIds.has(Number(lvl.user_id)) ? { ...lvl, user_id: '' } : lvl
      )),
    }));
    setSetupError('');
  };
  const saveSetup = async () => {
    if (!setupModal?.subproject?.id) return;
    setSetupError('');
    const sub = setupModal.subproject;
    if (hasPerm(user, 'approval_flows', 'manage') && setupModal.approval_required) {
      const validLevels = (setupModal.levels || []).filter(
        (l) => l.user_id && setupSelectedMemberIds.includes(Number(l.user_id)),
      );
      if (validLevels.length === 0) {
        const msg = setupSelectedMembers.length === 0
          ? 'Select at least one tower member above, or choose "Approval not required (skip)".'
          : 'Add at least one approver or choose "Approval not required (skip)".';
        setSetupError(msg);
        toast(msg, 'err');
        return;
      }
      const seenUserIds = new Set();
      for (const l of validLevels) {
        const uid = Number(l.user_id);
        if (seenUserIds.has(uid)) {
          const msg = 'The same person cannot be assigned to multiple approval levels.';
          setSetupError(msg);
          toast(msg, 'err');
          return;
        }
        seenUserIds.add(uid);
      }
    }
    setBusy(true);
    try {
      await apiPut(`/subprojects/${sub.id}`, {
        name: sub.name,
        code: sub.code || null,
        location: sub.location || null,
        member_ids: setupSelectedMemberIds,
      });
      if (hasPerm(user, 'approval_flows', 'manage')) {
        const required = !!setupModal.approval_required;
        const cleanLevels = required
          ? (setupModal.levels || [])
              .filter((l) => l.user_id && setupSelectedMemberIds.includes(Number(l.user_id)))
              .map((l) => ({
                user_id: Number(l.user_id),
                designation: l.designation || '',
                time_limit: Math.max(1, Number(l.time_limit) || 1),
                time_unit: l.time_unit || 'days',
              }))
          : [];
        await apiPost('/approval-flows', {
          project_id: Number(sub.project_id || selected?.id),
          subproject_id: Number(sub.id),
          approval_required: required,
          levels: cleanLevels,
        });
      }
      toast('Tower setup saved');
      closeSetupModal();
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
              <div className="card-pad flex-between" style={{ borderBottom: '1px solid var(--border)', flexWrap: 'wrap', gap: 10 }}>
                <div>
                  <h3 className="card-title">
                    {projectDetailsAllowed
                      ? <Link className="hl-link" href={`/projects/${selected.id}`}>{selected.name}</Link>
                      : <span className="muted" title={projectDetailsUnavailableMessage} role="button" aria-disabled="true" onClick={() => toast(projectDetailsUnavailableMessage, 'err')} style={{ cursor: 'not-allowed' }}>{selected.name}</span>}
                    {selected.is_active === false && <span className="pill red" style={{ marginLeft: 8 }}>Inactive</span>}
                  </h3>
                  <div className="card-sub" style={{ margin: 0 }}>
                    {selected.location || 'No location'} • Code {selected.short_code}
                    {selected.building_type_id ? ` • ${(options.building_type || []).find((o) => Number(o.id) === Number(selected.building_type_id))?.label || ''}` : ''}
                  </div>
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
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))', gap: 12 }}>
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
                          {s.members?.length ? s.members.map((m) => (
                            <span key={m.id} className="pill blue" style={{ marginRight: 4, marginBottom: 4 }}>
                              {m.name}{m.role?.name ? <span style={{ opacity: 0.78, fontWeight: 500 }}> · {m.role.name}</span> : null}
                            </span>
                          )) : <span className="muted">None assigned</span>}
                        </div>
                        <div style={{ fontSize: 12.5, marginTop: 6 }}>
                          <span className="muted" style={{ fontWeight: 600 }}>Approval: </span>
                          {s.approval_levels?.length ? (
                            <span style={{ display: 'inline-flex', flexWrap: 'wrap', alignItems: 'center', gap: 4 }}>
                              {s.approval_levels.map((lvl, idx) => (
                                <span key={`${s.id}-lvl-${lvl.level}`} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                                  <span className="pill amber" style={{ marginBottom: 2 }}>
                                    L{lvl.level}: {lvl.user_name}{lvl.role ? <span style={{ opacity: 0.8, fontWeight: 500 }}> · {lvl.role}</span> : null}
                                  </span>
                                  {idx < s.approval_levels.length - 1 && <span className="muted" style={{ fontSize: 11 }}>→</span>}
                                </span>
                              ))}
                            </span>
                          ) : <span className="muted">Not configured</span>}
                        </div>
                        <div className="flex mt14" style={{ gap: 6, flexWrap: 'wrap' }}>
                          {subprojectDetailsAllowed
                            ? <Link className="btn xs primary icon-action" href={`/subprojects/${s.id}`} aria-label="Open tower details" title="Open tower details"><IcEye /></Link>
                            : <button className="btn xs primary icon-action" type="button" aria-label="Open tower details" title={subprojectDetailsUnavailableMessage} aria-disabled="true" style={{ cursor: 'not-allowed' }} onClick={() => toast(subprojectDetailsUnavailableMessage, 'err')}><IcEye /></button>}
                          {canSub('edit') && <button className="btn xs icon-action" aria-label="Edit tower and members" title="Edit tower and members" onClick={async () => { try { setBtHeads((await apiGet('/settings/building-type-heads')) || {}); } catch {} setMemberDropdownOpen(false); setHeadDropdownOpen(false); setSErrors({}); const effectiveBtId = selected?.building_type_id || s.building_type_id || ''; const effectiveCtId = selected?.construction_type_id || s.construction_type_id || ''; setSModal({ id: s.id, name: s.name, code: s.code || '', location: s.location || '', building_type_id: effectiveBtId, construction_type_id: effectiveCtId, budget_head_ids: (s.budget_head_ids || []).map(Number), head_search: '', copy_budget_heads_to_subproject_ids: [], member_ids: s.members.map((m) => m.id), member_search: '', copy_to_subproject_ids: [] }); }}><IcEdit /></button>}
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
        <Modal title={pModal.id ? 'Edit Project' : 'New Project'} onClose={closeProjectModal}
          footer={<><button className="btn" onClick={closeProjectModal}>Cancel</button><button className="btn primary" disabled={busy} onClick={saveProject}>{busy ? <span className="spinner" /> : 'Save'}</button></>}>
          <div className="form-grid">
            <div className={`field span-2${pErrors.name ? ' has-error' : ''}`}>
              <label htmlFor="project-name">Project name <span className="req" aria-hidden="true">*</span></label>
              <input
                id="project-name"
                className="input"
                required
                maxLength={255}
                aria-invalid={!!pErrors.name}
                aria-describedby={pErrors.name ? 'project-name-error' : undefined}
                value={pModal.name}
                onChange={(e) => { setPModal({ ...pModal, name: e.target.value }); clearPError('name'); }}
                placeholder="e.g. KWT Pimpri II"
              />
              {pErrors.name && <div id="project-name-error" className="field-error" role="alert">{pErrors.name}</div>}
            </div>
            <div className={`field${pErrors.short_code ? ' has-error' : ''}`}>
              <label htmlFor="project-short-code">Short code <span className="req" aria-hidden="true">*</span></label>
              <input
                id="project-short-code"
                className="input"
                required
                maxLength={50}
                aria-invalid={!!pErrors.short_code}
                aria-describedby={pErrors.short_code ? 'project-short-code-error' : undefined}
                value={pModal.short_code}
                onChange={(e) => { setPModal({ ...pModal, short_code: e.target.value.toUpperCase() }); clearPError('short_code'); }}
                placeholder="e.g. PL1412"
              />
              {pErrors.short_code && <div id="project-short-code-error" className="field-error" role="alert">{pErrors.short_code}</div>}
            </div>
            <div className={`field${pErrors.location_id || pErrors.location ? ' has-error' : ''}`}>
              <label>Location</label>
              <AddableSelect value={pModal.location_id || ''} options={options.location} addType="location" addTitle="Add location"
                placeholder="— Select location —"
                onChange={(v) => {
                  const m = options.location.find((o) => String(o.id) === String(v));
                  setPModal({ ...pModal, location_id: v || null, location: m?.label || '' });
                  clearPError('location_id', 'location');
                }} />
              {(pErrors.location_id || pErrors.location) && <div className="field-error" role="alert">{pErrors.location_id || pErrors.location}</div>}
            </div>
            <div className={`field${pErrors.building_type_id ? ' has-error' : ''}`}>
              <label>Building type <span className="req" aria-hidden="true">*</span></label>
              <AddableSelect value={pModal.building_type_id || ''} options={options.building_type || []} addType="building_type" addTitle="Add building type"
                placeholder="— Select building type —"
                onChange={(v) => {
                  const mapped = v ? (btHeads[v] || btHeads[Number(v)] || []).map(Number) : [];
                  setPModal({ ...pModal, building_type_id: v || '', budget_head_ids: mapped });
                  clearPError('building_type_id', ...(mapped.length ? ['budget_head_ids'] : []));
                }} />
              {pErrors.building_type_id && <div className="field-error" role="alert">{pErrors.building_type_id}</div>}
            </div>
            <div className={`field${pErrors.construction_type_id ? ' has-error' : ''}`}>
              <label>Construction type <span className="req" aria-hidden="true">*</span></label>
              <AddableSelect value={pModal.construction_type_id || ''} options={options.construction_type || []} addType="construction_type" addTitle="Add construction type"
                placeholder="— Select construction type —"
                onChange={(v) => { setPModal({ ...pModal, construction_type_id: v || '' }); clearPError('construction_type_id'); }} />
              {pErrors.construction_type_id && <div className="field-error" role="alert">{pErrors.construction_type_id}</div>}
            </div>
            <div className={`field span-full${pErrors.budget_head_ids ? ' has-error' : ''}`}>
              <label className="flex-between" style={{ gap: 8, flexWrap: 'wrap' }}>
                <span>Included budget heads <span className="req" aria-hidden="true">*</span> — {(pModal.budget_head_ids || []).length} selected</span>
                {pModal.building_type_id && canMapBtHeads && (() => {
                  const btLabel = (options.building_type || []).find((o) => Number(o.id) === Number(pModal.building_type_id))?.label || 'building type';
                  const hasMap = (btHeads[pModal.building_type_id] || btHeads[Number(pModal.building_type_id)] || []).length > 0;
                  return (
                    <button type="button" className="hl-link" style={{ background: 'none', border: 0, padding: 0, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                      onClick={() => openBtMapModal(pModal.building_type_id, 'project')}>
                      {hasMap ? `Manage ${btLabel} heads` : `+ Assign heads to ${btLabel}`}
                    </button>
                  );
                })()}
              </label>
              {(() => {
                const btId = pModal.building_type_id;
                const mappedIds = btId ? (btHeads[btId] || btHeads[Number(btId)] || []).map(Number).filter(Boolean) : [];
                const hasMapped = !!btId && mappedIds.length > 0;
                const availableHeads = hasMapped
                  ? (options.budget_head || []).filter((h) => mappedIds.includes(Number(h.id)))
                  : (btId ? [] : (options.budget_head || []));
                const hSearch = String(pModal.head_search || '').trim().toLowerCase();
                const filteredHeads = availableHeads.filter((h) => String(h.label || '').toLowerCase().includes(hSearch));
                const selIds = (pModal.budget_head_ids || []).map(Number);
                const conflictingSel = hasMapped
                  ? (options.budget_head || []).filter((h) => !mappedIds.includes(Number(h.id)) && selIds.includes(Number(h.id)))
                  : [];
                const selLabels = (options.budget_head || []).filter((h) => selIds.includes(Number(h.id))).map((h) => h.label);
                return (
                  <div ref={pHeadRef}>
                    <button type="button" className="input flex-between" style={{ display: 'flex', alignItems: 'center', textAlign: 'left', cursor: 'pointer' }}
                      aria-expanded={pHeadDropdownOpen} aria-invalid={!!pErrors.budget_head_ids} onClick={() => setPHeadDropdownOpen((open) => !open)}>
                      <span>{selIds.length ? `${selIds.length} budget head${selIds.length === 1 ? '' : 's'} selected` : btId ? 'Select budget heads for this building type…' : 'Select building type first…'}</span>
                      <IcChevron style={{ transform: 'rotate(90deg)' }} />
                    </button>
                    {pHeadDropdownOpen && (
                      <div className="member-select-menu" role="group" aria-label="Select project budget heads">
                        <input className="input" type="search" placeholder="Search budget heads…" value={pModal.head_search || ''}
                          onChange={(e) => setPModal({ ...pModal, head_search: e.target.value })} />
                        <div className="member-select-options">
                          {filteredHeads.map((h) => (
                            <label key={h.id} className="member-select-option">
                              <input type="checkbox" className="check" checked={selIds.includes(Number(h.id))}
                                onChange={(e) => {
                                  const next = new Set(selIds);
                                  if (e.target.checked) next.add(Number(h.id)); else next.delete(Number(h.id));
                                  const nextArr = [...next];
                                  setPModal({ ...pModal, budget_head_ids: nextArr });
                                  if (nextArr.length > 0) clearPError('budget_head_ids');
                                }} />
                              <span>{h.label}</span>
                            </label>
                          ))}
                          {filteredHeads.length === 0 && (
                            <div className="empty">
                              {btId ? (
                                <div style={{ display: 'grid', gap: 8, justifyItems: 'center' }}>
                                  <span>No budget heads mapped to this building type yet.</span>
                                  {canMapBtHeads ? (
                                    <button type="button" className="btn xs primary" onClick={() => openBtMapModal(btId, 'project')}>
                                      Assign budget heads
                                    </button>
                                  ) : (
                                    <span className="hint">Ask an admin to map them in Settings → Heads &amp; WBS → Building Type Heads.</span>
                                  )}
                                </div>
                              ) : 'Select a building type first.'}
                            </div>
                          )}
                        </div>
                        {conflictingSel.length > 0 && (
                          <div style={{ marginTop: 8, padding: 8, border: '1px solid var(--amber)', borderRadius: 8 }}>
                            <div className="hint" style={{ color: 'var(--amber)', marginBottom: 4 }}>
                              Heads outside this building type — uncheck to remove:
                            </div>
                            {conflictingSel.map((h) => (
                              <label key={h.id} className="member-select-option">
                                <input type="checkbox" className="check" checked
                                  onChange={() => setPModal({ ...pModal, budget_head_ids: selIds.filter((id) => id !== Number(h.id)) })} />
                                <span>{h.label}</span>
                              </label>
                            ))}
                          </div>
                        )}
                        <div className="flex-between mt8">
                          <span className="hint" style={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selLabels.join(', ') || 'None selected'}</span>
                          <div className="flex" style={{ gap: 6 }}>
                            {availableHeads.length > 0 && (
                              <button type="button" className="btn xs" onClick={() => {
                                const nextArr = availableHeads.every((h) => selIds.includes(Number(h.id))) ? [] : availableHeads.map((h) => Number(h.id));
                                setPModal({ ...pModal, budget_head_ids: nextArr });
                                if (nextArr.length > 0) clearPError('budget_head_ids');
                              }}>
                                {availableHeads.every((h) => selIds.includes(Number(h.id))) ? 'Clear all' : 'Select all'}
                              </button>
                            )}
                            <button type="button" className="btn xs" onClick={() => setPHeadDropdownOpen(false)}>Done</button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
              {pErrors.budget_head_ids && <div className="field-error" role="alert">{pErrors.budget_head_ids}</div>}
            </div>
            <div className={`field${pErrors.client_id ? ' has-error' : ''}`}>
              <label htmlFor="project-client">Client</label>
              <AddableSelect
                value={pModal.client_id || ''}
                options={clients}
                labelKey="name"
                allowAdd={hasPerm(user, 'clients', 'create')}
                addTitle="Add client"
                placeholder="— None —"
                onAdd={async ({ label }) => {
                  const created = await apiPost('/clients', { name: label });
                  setClients((prev) => [...prev, created].sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))));
                  toast('Client added');
                  return created;
                }}
                onChange={(v) => { setPModal({ ...pModal, client_id: v || null }); clearPError('client_id'); }}
              />
              {pErrors.client_id && <div className="field-error" role="alert">{pErrors.client_id}</div>}
            </div>
            <div className={`field span-full${pErrors.description ? ' has-error' : ''}`}>
              <label htmlFor="project-description">Description</label>
              <textarea
                id="project-description"
                className="input"
                aria-invalid={!!pErrors.description}
                aria-describedby={pErrors.description ? 'project-description-error' : undefined}
                value={pModal.description || ''}
                onChange={(e) => { setPModal({ ...pModal, description: e.target.value }); clearPError('description'); }}
              />
              {pErrors.description && <div id="project-description-error" className="field-error" role="alert">{pErrors.description}</div>}
            </div>
          </div>
        </Modal>
      )}

      {sModal && (
        <Modal title={sModal.id ? `Edit ${sModal.name}` : `Add Tower to ${selected?.name}`} onClose={closeSubModal}
          footer={<><button className="btn" onClick={closeSubModal}>Cancel</button><button className="btn primary" disabled={busy} onClick={saveSub}>{busy ? <span className="spinner" /> : 'Save'}</button></>}>
          <div className="form-grid">
            <div className={`field span-2${sErrors.name ? ' has-error' : ''}`}>
              <label htmlFor="subproject-name">Tower / Subproject name <span className="req" aria-hidden="true">*</span></label>
              <input
                id="subproject-name"
                className="input"
                required
                maxLength={255}
                aria-invalid={!!sErrors.name}
                aria-describedby={sErrors.name ? 'subproject-name-error' : undefined}
                value={sModal.name}
                onChange={(e) => { setSModal({ ...sModal, name: e.target.value }); clearSError('name'); }}
                placeholder="e.g. Tower 4"
              />
              {sErrors.name && <div id="subproject-name-error" className="field-error" role="alert">{sErrors.name}</div>}
            </div>
            <div className={`field${sErrors.code ? ' has-error' : ''}`}>
              <label>Project code <span className="muted" style={{ fontWeight: 400 }}>(auto-filled, read-only)</span></label>
              <div style={{ position: 'relative' }} ref={codeRef}>
                <input
                  className="input"
                  value={sModal.id ? sModal.code : (selected?.short_code || sModal.code)}
                  readOnly={!sModal.id}
                  maxLength={50}
                  aria-invalid={!!sErrors.code}
                  onFocus={() => sModal.id && setCodeOpen(true)}
                  onChange={(e) => { setSModal({ ...sModal, code: e.target.value }); setCodeOpen(true); clearSError('code'); }}
                  placeholder="Project code"
                  autoComplete="off"
                />
                {codeOpen && sModal.id && (
                  <div className="code-menu">
                    {codeOptions.length === 0 ? (
                      <div className="code-empty">No tower codes yet for {selected?.name} — type to create the first one.</div>
                    ) : codeOptions.map((c) => (
                      <button key={c} type="button" className="code-opt" onClick={() => { setSModal({ ...sModal, code: c }); setCodeOpen(false); clearSError('code'); }}>{c}</button>
                    ))}
                  </div>
                )}
              </div>
              {sErrors.code && <div className="field-error" role="alert">{sErrors.code}</div>}
            </div>
            <div className={`field${sErrors.building_type_id ? ' has-error' : ''}`}>
              <label>
                Building type <span className="req" aria-hidden="true">*</span>
                {selected?.building_type_id && <span className="muted" style={{ fontWeight: 400 }}> (from project)</span>}
              </label>
              <AddableSelect
                value={selected?.building_type_id || sModal.building_type_id || ''}
                options={options.building_type || []}
                addType="building_type"
                addTitle="Add building type"
                allowAdd={!selected?.building_type_id}
                disabled={!!selected?.building_type_id}
                placeholder="— Select building type —"
                onChange={(v) => {
                  const mapped = v ? (btHeads[v] || btHeads[Number(v)] || []).map(Number) : [];
                  setSModal({ ...sModal, building_type_id: v || null, budget_head_ids: mapped });
                  clearSError('building_type_id', ...(mapped.length ? ['budget_head_ids'] : []));
                }}
              />
              {sErrors.building_type_id && <div className="field-error" role="alert">{sErrors.building_type_id}</div>}
            </div>
            <div className={`field${sErrors.construction_type_id ? ' has-error' : ''}`}>
              <label>
                Construction type <span className="req" aria-hidden="true">*</span>
                {selected?.construction_type_id && <span className="muted" style={{ fontWeight: 400 }}> (from project)</span>}
              </label>
              <AddableSelect
                value={selected?.construction_type_id || sModal.construction_type_id || ''}
                options={options.construction_type || []}
                addType="construction_type"
                addTitle="Add construction type"
                allowAdd={!selected?.construction_type_id}
                disabled={!!selected?.construction_type_id}
                placeholder="— Select construction type —"
                onChange={(v) => { setSModal({ ...sModal, construction_type_id: v || null }); clearSError('construction_type_id'); }}
              />
              {sErrors.construction_type_id && <div className="field-error" role="alert">{sErrors.construction_type_id}</div>}
            </div>
            <div className={`field span-full${sErrors.budget_head_ids ? ' has-error' : ''}`}>
              <label>Included budget heads <span className="req" aria-hidden="true">*</span> — {(sModal.budget_head_ids || []).length} selected</label>
              {(() => {
                const btId = selected?.building_type_id || sModal.building_type_id;
                const projHeadIds = (selected?.budget_head_ids || []).map(Number).filter(Boolean);
                const mappedIds = projHeadIds.length > 0
                  ? projHeadIds
                  : (btId ? (btHeads[btId] || btHeads[Number(btId)] || []).map(Number) : null);
                const availableHeads = mappedIds ? (options.budget_head || []).filter((h) => mappedIds.includes(Number(h.id))) : (options.budget_head || []);
                const hSearch = String(sModal.head_search || '').trim().toLowerCase();
                const filteredHeads = availableHeads.filter((h) => String(h.label || '').toLowerCase().includes(hSearch));
                const selIds = (sModal.budget_head_ids || []).map(Number);
                const selLabels = availableHeads.filter((h) => selIds.includes(Number(h.id))).map((h) => h.label);
                return (
                  <div ref={headRef}>
                    <button type="button" className="input flex-between" style={{ display: 'flex', alignItems: 'center', textAlign: 'left', cursor: 'pointer' }}
                      aria-expanded={headDropdownOpen} aria-invalid={!!sErrors.budget_head_ids} onClick={() => setHeadDropdownOpen((open) => !open)}>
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
                                  const nextArr = [...next];
                                  setSModal({ ...sModal, budget_head_ids: nextArr });
                                  if (nextArr.length > 0) clearSError('budget_head_ids');
                                }} />
                              <span>{h.label}</span>
                            </label>
                          ))}
                          {filteredHeads.length === 0 && (
                            <div className="empty">
                              {btId ? (
                                <div style={{ display: 'grid', gap: 8, justifyItems: 'center' }}>
                                  <span>No budget heads mapped to this building type yet.</span>
                                  {canMapBtHeads ? (
                                    <button type="button" className="btn xs primary" onClick={() => openBtMapModal(btId, 'subproject')}>
                                      Assign budget heads
                                    </button>
                                  ) : (
                                    <span className="hint">Ask an admin to map them in Settings → Heads &amp; WBS → Building Type Heads.</span>
                                  )}
                                </div>
                              ) : 'No budget heads found'}
                            </div>
                          )}
                        </div>
                        <div className="flex-between mt8">
                          <span className="hint" style={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{selLabels.join(', ') || 'None selected'}</span>
                          <div className="flex" style={{ gap: 6 }}>
                            {availableHeads.length > 0 && (
                              <button type="button" className="btn xs" onClick={() => {
                                const nextArr = selIds.length === availableHeads.length ? [] : availableHeads.map((h) => Number(h.id));
                                setSModal({ ...sModal, budget_head_ids: nextArr });
                                if (nextArr.length > 0) clearSError('budget_head_ids');
                              }}>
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
              {sErrors.budget_head_ids && <div className="field-error" role="alert">{sErrors.budget_head_ids}</div>}
            </div>
            {!sModal.id && subs.length > 0 && (
              <div className="field span-full">
                <label>Assign the same budget heads to other towers in this project</label>
                <div className="card" style={{ padding: 10, maxHeight: 130, overflowY: 'auto', boxShadow: 'none' }}>
                  {subs.map((s) => (
                    <label key={s.id} className="flex" style={{ padding: '5px 4px', cursor: 'pointer' }}>
                      <input type="checkbox" className="check" checked={(sModal.copy_budget_heads_to_subproject_ids || []).includes(s.id)}
                        onChange={(e) => setSModal({ ...sModal, copy_budget_heads_to_subproject_ids: e.target.checked ? [...(sModal.copy_budget_heads_to_subproject_ids || []), s.id] : (sModal.copy_budget_heads_to_subproject_ids || []).filter((x) => x !== s.id) })} />
                      <span>{s.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <div className={`field span-full${sErrors.member_ids ? ' has-error' : ''}`}>
              <label>Assign members — {selectedMemberIds.length} selected</label>
              <div ref={memberRef}>
                <button type="button" className="input flex-between" style={{ display: 'flex', alignItems: 'center', textAlign: 'left', cursor: 'pointer' }}
                  aria-expanded={memberDropdownOpen} aria-controls="member-options-menu" aria-invalid={!!sErrors.member_ids}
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
                            onChange={(e) => { toggleMember(member.id, e.target.checked); clearSError('member_ids'); }} />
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
              {sErrors.member_ids && <div className="field-error" role="alert">{sErrors.member_ids}</div>}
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
        <Modal title={`Setup ${setupModal.subproject?.name}: Members & Approval`} onClose={closeSetupModal}
          footer={<>
            <button className="btn" onClick={closeSetupModal}>Skip for now</button>
            <button className="btn primary" disabled={busy} onClick={saveSetup}>{busy ? <span className="spinner" /> : 'Save setup'}</button>
          </>}>
          <div className="form-grid">
            <div className="field span-full">
              <label>Members on {setupModal.subproject?.name} ({setupSelectedMemberIds.length} selected)</label>
              <div ref={setupMemberRef}>
                <button type="button" className="input flex-between" style={{ display: 'flex', alignItems: 'center', textAlign: 'left', cursor: 'pointer' }}
                  aria-expanded={setupMemberDropdownOpen} aria-controls="setup-member-options-menu"
                  onClick={() => setSetupMemberDropdownOpen((open) => !open)}>
                  <span>{setupSelectedMemberIds.length ? `${setupSelectedMemberIds.length} member${setupSelectedMemberIds.length === 1 ? '' : 's'} selected` : 'Select members'}</span>
                  <IcChevron style={{ transform: 'rotate(90deg)' }} />
                </button>
                {setupMemberDropdownOpen && (
                  <div className="member-select-menu" id="setup-member-options-menu" role="group" aria-label="Select tower members">
                    <input className="input" type="search" placeholder="Search members…" value={setupModal.member_search || ''}
                      onChange={(e) => setSetupModal({ ...setupModal, member_search: e.target.value })} />
                    <div className="member-select-options">
                      {setupFilteredMembers.map((member) => (
                        <label key={member.id} className="member-select-option">
                          <input type="checkbox" className="check" checked={setupSelectedMemberIds.includes(Number(member.id))}
                            onChange={(e) => toggleSetupMember(member.id, e.target.checked)} />
                          <span>{member.name}<span className="hint"> — {member.role?.name || member.user_type}</span></span>
                        </label>
                      ))}
                      {setupFilteredMembers.length === 0 && <div className="empty">No members found</div>}
                    </div>
                    <div className="flex-between mt8">
                      <span className="hint" style={{ maxWidth: 320, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{setupSelectedMembers.map((member) => member.name).join(', ') || 'No members selected'}</span>
                      <button type="button" className="btn xs" onClick={() => setSetupMemberDropdownOpen(false)}>Done</button>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {hasPerm(user, 'approval_flows', 'manage') && (
              <div className={`field span-full${setupError ? ' has-error' : ''}`}>
                <label>Bill approval sequence</label>
                <div className="flex" style={{ gap: 16, marginBottom: 10, flexWrap: 'wrap' }}>
                  <label className="flex" style={{ gap: 7, cursor: 'pointer', fontWeight: 600, fontSize: 13.5 }}>
                    <input type="radio" name="setup_approval" checked={!!setupModal.approval_required}
                      onChange={() => { setSetupModal({ ...setupModal, approval_required: true }); setSetupError(''); }} />
                    <span>Approval required</span>
                  </label>
                  <label className="flex" style={{ gap: 7, cursor: 'pointer', fontWeight: 600, fontSize: 13.5 }}>
                    <input type="radio" name="setup_approval" checked={!setupModal.approval_required}
                      onChange={() => { setSetupModal({ ...setupModal, approval_required: false }); setSetupError(''); }} />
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
                          onChange={(e) => {
                            setSetupModal({
                              ...setupModal,
                              levels: setupModal.levels.map((l, i) => (i === idx ? { ...l, user_id: e.target.value } : l)),
                            });
                            setSetupError('');
                          }}>
                          <option value="">{setupSelectedMembers.length ? 'Select approver…' : 'Select tower members first…'}</option>
                          {setupSelectedMembers.map((u) => {
                            const takenIdx = (setupModal.levels || []).findIndex(
                              (other, otherIdx) => otherIdx !== idx && other.user_id && Number(other.user_id) === Number(u.id),
                            );
                            const label = takenIdx >= 0 ? `${u.name} (already in Level ${takenIdx + 1})` : u.name;
                            return <option key={u.id} value={u.id} disabled={takenIdx >= 0}>{label}</option>;
                          })}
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
                    {setupSelectedMembers.length === 0 && (
                      <div className="hint" style={{ marginBottom: 8 }}>Select at least one member above to pick approvers.</div>
                    )}
                    <button type="button" className="btn sm"
                      disabled={setupSelectedMembers.length > 0 && setupModal.levels.length >= setupSelectedMembers.length}
                      title={setupSelectedMembers.length > 0 && setupModal.levels.length >= setupSelectedMembers.length ? 'All selected tower members are already assigned a level' : undefined}
                      onClick={() => setSetupModal({ ...setupModal, levels: [...setupModal.levels, { user_id: '', designation: '', time_limit: 1, time_unit: 'days' }] })}>
                      + Add level
                    </button>
                  </div>
                )}
                {setupError && <div className="field-error" role="alert">{setupError}</div>}
              </div>
            )}
          </div>
        </Modal>
      )}
      {btMapModal && (
        <Modal
          title={`Assign Budget Heads — ${btMapModal.buildingTypeLabel}`}
          onClose={() => setBtMapModal(null)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setBtMapModal(null)}>Cancel</button>
              <button type="button" className="btn primary" disabled={busy || (options.budget_head || []).length === 0} onClick={saveBtMap}>
                {busy ? <span className="spinner" /> : 'Save mapping'}
              </button>
            </>
          }
        >
          {(options.budget_head || []).length === 0 ? (
            <div className="empty">
              No budget heads exist yet. Create them in{' '}
              <Link className="hl-link" href="/settings/wbs?tab=heads">Settings → Budget Heads</Link> first.
            </div>
          ) : (() => {
            const allHeads = options.budget_head || [];
            const q = String(btMapModal.search || '').trim().toLowerCase();
            const filtered = allHeads.filter((h) => String(h.label || '').toLowerCase().includes(q));
            const selectedIds = btMapModal.headIds.map(Number);
            const allSelected = allHeads.length > 0 && selectedIds.length === allHeads.length;
            const toggleHead = (headId, checked) => {
              const next = new Set(selectedIds);
              if (checked) next.add(Number(headId)); else next.delete(Number(headId));
              setBtMapModal((prev) => (prev ? { ...prev, headIds: [...next], error: '' } : prev));
            };
            return (
              <div className={`field${btMapModal.error ? ' has-error' : ''}`}>
                <div className="hint" style={{ marginBottom: 6 }}>
                  Select the budget heads allowed for <b>{btMapModal.buildingTypeLabel}</b>. Saving will also select them here.
                </div>
                <div className="flex-between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 4 }}>
                  <input className="input sm" type="search" style={{ flex: '1 1 200px' }} placeholder="Search budget heads…"
                    value={btMapModal.search} onChange={(e) => setBtMapModal((prev) => (prev ? { ...prev, search: e.target.value } : prev))} />
                  <div className="flex" style={{ gap: 6 }}>
                    <span className="hint">{selectedIds.length} selected</span>
                    <button type="button" className="btn xs" onClick={() => setBtMapModal((prev) => (prev ? {
                      ...prev,
                      headIds: allSelected ? [] : allHeads.map((h) => Number(h.id)),
                      error: '',
                    } : prev))}>
                      {allSelected ? 'Clear all' : 'Select all'}
                    </button>
                  </div>
                </div>
                <div className="member-select-options" style={{ maxHeight: 280, border: '1px solid var(--border)', borderRadius: 8, padding: 6 }}>
                  {filtered.map((h) => (
                    <label key={h.id} className="member-select-option">
                      <input type="checkbox" className="check" checked={selectedIds.includes(Number(h.id))}
                        onChange={(e) => toggleHead(h.id, e.target.checked)} />
                      <span>{h.label}</span>
                    </label>
                  ))}
                  {filtered.length === 0 && <div className="empty">No matching budget heads</div>}
                </div>
                {btMapModal.error && <div className="field-error" role="alert">{btMapModal.error}</div>}
              </div>
            );
          })()}
        </Modal>
      )}
    </AppShell>
  );
}
