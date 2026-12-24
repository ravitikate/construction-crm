'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import Modal from '@/components/Modal';
import AddableSelect from '@/components/AddableSelect';
import SearchableSelect from '@/components/SearchableSelect';
import { apiGet, apiPost, apiPut } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { useOptions } from '@/lib/options';
import { IcChevron, IcTrash } from '@/components/Icons';

export default function AddSubprojectModal({ project, existingSubs = [], onClose, onCreated }) {
  const { user } = useAuth();
  const toast = useToast();
  const options = useOptions();
  const canMapBtHeads = hasPerm(user, 'masters', 'manage') || hasPerm(user, 'permissions', 'manage');

  const [members, setMembers] = useState([]);
  const [btHeads, setBtHeads] = useState({});
  const [btMapModal, setBtMapModal] = useState(null);
  const [headDropdownOpen, setHeadDropdownOpen] = useState(false);
  const [memberDropdownOpen, setMemberDropdownOpen] = useState(false);
  const [setupMemberDropdownOpen, setSetupMemberDropdownOpen] = useState(false);
  const [setupModal, setSetupModal] = useState(null);
  const [setupError, setSetupError] = useState('');
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(() => ({
    project_id: project?.id,
    name: '',
    code: project?.short_code || '',
    location: project?.location || '',
    building_type_id: project?.building_type_id || '',
    construction_type_id: project?.construction_type_id || '',
    budget_head_ids: (project?.budget_head_ids || []).map(Number).filter(Boolean),
    head_search: '',
    copy_budget_heads_to_subproject_ids: [],
    member_ids: [],
    member_search: '',
    copy_to_subproject_ids: [],
  }));

  const headRef = useRef(null);
  const memberRef = useRef(null);
  const setupMemberRef = useRef(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [usersRes, mappingRes] = await Promise.all([
          apiGet('/users?page=1&per_page=100'),
          apiGet('/settings/building-type-heads').catch(() => ({})),
        ]);
        if (!active) return;
        setMembers(usersRes?.data || []);
        const mapping = mappingRes || {};
        setBtHeads(mapping);
        const projBtId = project?.building_type_id || '';
        const projHeadIds = (project?.budget_head_ids || []).map(Number).filter(Boolean);
        const defaultHeads = projHeadIds.length > 0
          ? projHeadIds
          : (projBtId ? (mapping[projBtId] || mapping[Number(projBtId)] || []).map(Number) : []);
        setForm((prev) => ({
          ...prev,
          building_type_id: projBtId,
          construction_type_id: project?.construction_type_id || '',
          budget_head_ids: defaultHeads,
        }));
      } catch (e) {
        if (active) toast(errMsg(e), 'err');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => { active = false; };
  }, [project?.id, project?.building_type_id, project?.construction_type_id, toast]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const h = (ev) => {
      if (headRef.current && !headRef.current.contains(ev.target)) setHeadDropdownOpen(false);
      if (memberRef.current && !memberRef.current.contains(ev.target)) setMemberDropdownOpen(false);
      if (setupMemberRef.current && !setupMemberRef.current.contains(ev.target)) setSetupMemberDropdownOpen(false);
    };
    document.addEventListener('mousedown', h);
    return () => document.removeEventListener('mousedown', h);
  }, []);

  const clearError = (...fields) => {
    setErrors((prev) => {
      if (!fields.some((f) => prev[f])) return prev;
      const next = { ...prev };
      fields.forEach((f) => delete next[f]);
      return next;
    });
  };

  const effectiveBtId = project?.building_type_id || form.building_type_id;
  const effectiveCtId = project?.construction_type_id || form.construction_type_id;

  const selectedMemberIds = (form.member_ids || []).map(Number);
  const assignableMembers = members.filter((member) =>
    ['employee', 'admin'].includes(member.user_type) || selectedMemberIds.includes(Number(member.id)));
  const memberSearch = String(form.member_search || '').trim().toLowerCase();
  const filteredMembers = assignableMembers.filter((member) => String(member.name || '').toLowerCase().includes(memberSearch));
  const selectedMembers = assignableMembers.filter((member) => selectedMemberIds.includes(Number(member.id)));

  const openBtMapModal = (buildingTypeId) => {
    const btId = Number(buildingTypeId);
    if (!btId) return;
    const btLabel = (options.building_type || []).find((o) => Number(o.id) === btId)?.label || 'Building type';
    const currentMapped = (btHeads[btId] || btHeads[String(btId)] || []).map(Number).filter(Boolean);
    setHeadDropdownOpen(false);
    setBtMapModal({
      buildingTypeId: btId,
      buildingTypeLabel: btLabel,
      headIds: currentMapped,
      search: '',
      error: '',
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
      setForm((prev) => ({ ...prev, budget_head_ids: savedIds }));
      clearError('budget_head_ids');
      toast(`Budget heads assigned to ${btMapModal.buildingTypeLabel}`);
      setBtMapModal(null);
    } catch (e) {
      const msg = errMsg(e);
      setBtMapModal((prev) => (prev ? { ...prev, error: msg } : prev));
      toast(msg, 'err');
    } finally { setBusy(false); }
  };

  const saveSub = async () => {
    const cleanHeadIds = [...new Set((form.budget_head_ids || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))];
    const nextErrors = {};
    if (!String(form.name || '').trim()) nextErrors.name = 'Tower / subproject name is required.';
    if (!effectiveBtId) nextErrors.building_type_id = 'Building type is required.';
    if (!effectiveCtId) nextErrors.construction_type_id = 'Construction type is required.';
    if (cleanHeadIds.length === 0) nextErrors.budget_head_ids = 'Select at least one budget head.';
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      toast(Object.values(nextErrors)[0], 'err');
      return;
    }
    setErrors({});
    setBusy(true);
    try {
      const payload = {
        project_id: Number(project.id),
        name: form.name.trim(),
        code: form.code?.trim() || null,
        location: form.location?.trim() || null,
        building_type_id: Number(effectiveBtId),
        construction_type_id: Number(effectiveCtId),
        budget_head_ids: cleanHeadIds,
        copy_budget_heads_to_subproject_ids: [...new Set((form.copy_budget_heads_to_subproject_ids || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))],
        member_ids: [...new Set((form.member_ids || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))],
        copy_to_subproject_ids: [...new Set((form.copy_to_subproject_ids || []).map(Number).filter((id) => Number.isInteger(id) && id > 0))],
      };
      const savedSub = await apiPost('/subprojects', payload);
      toast('Tower created');
      onCreated?.(savedSub);
      if (savedSub?.id) {
        setSetupMemberDropdownOpen(false);
        setSetupError('');
        setSetupModal({
          subproject: savedSub,
          member_ids: (savedSub.members || []).map((m) => Number(m.id)),
          member_search: '',
          approval_required: true,
          levels: [{ user_id: '', designation: '', time_limit: 1, time_unit: 'days' }],
        });
      } else {
        onClose?.();
      }
    } catch (e) {
      if (e?.errors && typeof e.errors === 'object') {
        const apiErrors = {};
        Object.entries(e.errors).forEach(([field, messages]) => {
          const key = field.split('.')[0];
          const msg = Array.isArray(messages) ? messages[0] : messages;
          if (msg && !apiErrors[key]) apiErrors[key] = String(msg);
        });
        setErrors(apiErrors);
      }
      toast(errMsg(e), 'err');
    } finally { setBusy(false); }
  };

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
          project_id: Number(project.id),
          subproject_id: Number(sub.id),
          approval_required: required,
          levels: cleanLevels,
        });
      }
      toast('Tower setup saved');
      onCreated?.(sub);
      onClose?.();
    } catch (e) {
      toast(errMsg(e), 'err');
    } finally { setBusy(false); }
  };

  if (setupModal) {
    return (
      <Modal
        title={`Setup ${setupModal.subproject?.name}: Members & Approval`}
        onClose={onClose}
        footer={
          <>
            <button type="button" className="btn" onClick={onClose}>Skip for now</button>
            <button type="button" className="btn primary" disabled={busy} onClick={saveSetup}>{busy ? <span className="spinner" /> : 'Save setup'}</button>
          </>
        }
      >
        <div className="form-grid">
          <div className="field span-full">
            <label>Members on {setupModal.subproject?.name} ({setupSelectedMemberIds.length} selected)</label>
            <div ref={setupMemberRef}>
              <button type="button" className="input flex-between" style={{ display: 'flex', alignItems: 'center', textAlign: 'left', cursor: 'pointer' }}
                aria-expanded={setupMemberDropdownOpen} onClick={() => setSetupMemberDropdownOpen((open) => !open)}>
                <span>{setupSelectedMemberIds.length ? `${setupSelectedMemberIds.length} member${setupSelectedMemberIds.length === 1 ? '' : 's'} selected` : 'Select members'}</span>
                <IcChevron style={{ transform: 'rotate(90deg)' }} />
              </button>
              {setupMemberDropdownOpen && (
                <div className="member-select-menu" role="group" aria-label="Select tower members">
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
                  <input type="radio" name="sub_setup_approval" checked={!!setupModal.approval_required}
                    onChange={() => { setSetupModal({ ...setupModal, approval_required: true }); setSetupError(''); }} />
                  <span>Approval required</span>
                </label>
                <label className="flex" style={{ gap: 7, cursor: 'pointer', fontWeight: 600, fontSize: 13.5 }}>
                  <input type="radio" name="sub_setup_approval" checked={!setupModal.approval_required}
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
    );
  }

  const btId = effectiveBtId;
  const projHeadIds = (project?.budget_head_ids || []).map(Number).filter(Boolean);
  const mappedIds = projHeadIds.length > 0
    ? projHeadIds
    : (btId ? (btHeads[btId] || btHeads[Number(btId)] || []).map(Number) : null);
  const availableHeads = mappedIds ? (options.budget_head || []).filter((h) => mappedIds.includes(Number(h.id))) : (options.budget_head || []);
  const hSearch = String(form.head_search || '').trim().toLowerCase();
  const filteredHeads = availableHeads.filter((h) => String(h.label || '').toLowerCase().includes(hSearch));
  const selIds = (form.budget_head_ids || []).map(Number);
  const selLabels = availableHeads.filter((h) => selIds.includes(Number(h.id))).map((h) => h.label);

  return (
    <>
      <Modal
        title={`Add Tower to ${project?.name}`}
        onClose={onClose}
        footer={
          <>
            <button type="button" className="btn" onClick={onClose}>Cancel</button>
            <button type="button" className="btn primary" disabled={busy || loading} onClick={saveSub}>{busy ? <span className="spinner" /> : 'Save'}</button>
          </>
        }
      >
        <div className="form-grid">
          <div className={`field span-2${errors.name ? ' has-error' : ''}`}>
            <label htmlFor="pd-subproject-name">Tower / Subproject name <span className="req" aria-hidden="true">*</span></label>
            <input
              id="pd-subproject-name"
              className="input"
              required
              maxLength={255}
              aria-invalid={!!errors.name}
              value={form.name}
              onChange={(e) => { setForm({ ...form, name: e.target.value }); clearError('name'); }}
              placeholder="e.g. Tower 2"
            />
            {errors.name && <div className="field-error" role="alert">{errors.name}</div>}
          </div>
          <div className="field">
            <label>Project code <span className="muted" style={{ fontWeight: 400 }}>(auto-filled, read-only)</span></label>
            <input className="input" value={project?.short_code || form.code} readOnly />
          </div>
          <div className={`field${errors.building_type_id ? ' has-error' : ''}`}>
            <label>
              Building type <span className="req" aria-hidden="true">*</span>
              {project?.building_type_id && <span className="muted" style={{ fontWeight: 400 }}> (from project)</span>}
            </label>
            <AddableSelect
              value={project?.building_type_id || form.building_type_id || ''}
              options={options.building_type || []}
              addType="building_type"
              addTitle="Add building type"
              allowAdd={!project?.building_type_id}
              disabled={!!project?.building_type_id}
              placeholder="— Select building type —"
              onChange={(v) => {
                const mapped = v ? (btHeads[v] || btHeads[Number(v)] || []).map(Number) : [];
                setForm({ ...form, building_type_id: v || '', budget_head_ids: mapped });
                clearError('building_type_id', ...(mapped.length ? ['budget_head_ids'] : []));
              }}
            />
            {errors.building_type_id && <div className="field-error" role="alert">{errors.building_type_id}</div>}
          </div>
          <div className={`field${errors.construction_type_id ? ' has-error' : ''}`}>
            <label>
              Construction type <span className="req" aria-hidden="true">*</span>
              {project?.construction_type_id && <span className="muted" style={{ fontWeight: 400 }}> (from project)</span>}
            </label>
            <AddableSelect
              value={project?.construction_type_id || form.construction_type_id || ''}
              options={options.construction_type || []}
              addType="construction_type"
              addTitle="Add construction type"
              allowAdd={!project?.construction_type_id}
              disabled={!!project?.construction_type_id}
              placeholder="— Select construction type —"
              onChange={(v) => { setForm({ ...form, construction_type_id: v || '' }); clearError('construction_type_id'); }}
            />
            {errors.construction_type_id && <div className="field-error" role="alert">{errors.construction_type_id}</div>}
          </div>
          <div className={`field span-full${errors.budget_head_ids ? ' has-error' : ''}`}>
            <label>Included budget heads <span className="req" aria-hidden="true">*</span> — {selIds.length} selected</label>
            <div ref={headRef}>
              <button type="button" className="input flex-between" style={{ display: 'flex', alignItems: 'center', textAlign: 'left', cursor: 'pointer' }}
                aria-expanded={headDropdownOpen} aria-invalid={!!errors.budget_head_ids} onClick={() => setHeadDropdownOpen((open) => !open)}>
                <span>{selIds.length ? `${selIds.length} budget head${selIds.length === 1 ? '' : 's'} selected` : btId ? 'Select budget heads for this building type…' : 'Select building type first…'}</span>
                <IcChevron style={{ transform: 'rotate(90deg)' }} />
              </button>
              {headDropdownOpen && (
                <div className="member-select-menu" role="group" aria-label="Select budget heads">
                  <input className="input" type="search" placeholder="Search budget heads…" value={form.head_search || ''}
                    onChange={(e) => setForm({ ...form, head_search: e.target.value })} />
                  <div className="member-select-options">
                    {filteredHeads.map((h) => (
                      <label key={h.id} className="member-select-option">
                        <input type="checkbox" className="check" checked={selIds.includes(Number(h.id))}
                          onChange={(e) => {
                            const next = new Set(selIds);
                            if (e.target.checked) next.add(Number(h.id)); else next.delete(Number(h.id));
                            const nextArr = [...next];
                            setForm({ ...form, budget_head_ids: nextArr });
                            if (nextArr.length > 0) clearError('budget_head_ids');
                          }} />
                        <span>{h.label}</span>
                      </label>
                    ))}
                    {filteredHeads.length === 0 && (
                      <div className="empty">
                        {btId ? (
                          <div style={{ display: 'grid', gap: 8, justifyItems: 'center' }}>
                            <span>No budget heads mapped to this building type yet.</span>
                            {canMapBtHeads && (
                              <button type="button" className="btn xs primary" onClick={() => openBtMapModal(btId)}>
                                Assign budget heads
                              </button>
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
                          setForm({ ...form, budget_head_ids: nextArr });
                          if (nextArr.length > 0) clearError('budget_head_ids');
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
            {errors.budget_head_ids && <div className="field-error" role="alert">{errors.budget_head_ids}</div>}
          </div>
          {existingSubs.length > 0 && (
            <div className="field span-full">
              <label>Assign the same budget heads to other towers in this project</label>
              <div className="card" style={{ padding: 10, maxHeight: 130, overflowY: 'auto', boxShadow: 'none' }}>
                {existingSubs.map((s) => (
                  <label key={s.id} className="flex" style={{ padding: '5px 4px', cursor: 'pointer' }}>
                    <input type="checkbox" className="check" checked={form.copy_budget_heads_to_subproject_ids.includes(s.id)}
                      onChange={(e) => setForm({ ...form, copy_budget_heads_to_subproject_ids: e.target.checked ? [...form.copy_budget_heads_to_subproject_ids, s.id] : form.copy_budget_heads_to_subproject_ids.filter((x) => x !== s.id) })} />
                    <span>{s.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <div className={`field span-full${errors.member_ids ? ' has-error' : ''}`}>
            <label>Assign members — {selectedMemberIds.length} selected</label>
            <div ref={memberRef}>
              <button type="button" className="input flex-between" style={{ display: 'flex', alignItems: 'center', textAlign: 'left', cursor: 'pointer' }}
                aria-expanded={memberDropdownOpen} onClick={() => setMemberDropdownOpen((open) => !open)}>
                <span>{selectedMemberIds.length ? `${selectedMemberIds.length} members selected` : 'Select members'}</span>
                <IcChevron style={{ transform: 'rotate(90deg)' }} />
              </button>
              {memberDropdownOpen && (
                <div className="member-select-menu" role="group" aria-label="Select members">
                  <input className="input" type="search" placeholder="Search members…" value={form.member_search || ''}
                    onChange={(e) => setForm({ ...form, member_search: e.target.value })} />
                  <div className="member-select-options">
                    {filteredMembers.map((member) => (
                      <label key={member.id} className="member-select-option">
                        <input type="checkbox" className="check" checked={selectedMemberIds.includes(Number(member.id))}
                          onChange={(e) => {
                            const next = new Set(selectedMemberIds);
                            if (e.target.checked) next.add(Number(member.id)); else next.delete(Number(member.id));
                            setForm({ ...form, member_ids: [...next] });
                            clearError('member_ids');
                          }} />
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
            {errors.member_ids && <div className="field-error" role="alert">{errors.member_ids}</div>}
          </div>
          {existingSubs.length > 0 && (
            <div className="field span-full">
              <label>Assign the same members to other towers in this project</label>
              <div className="card" style={{ padding: 10, maxHeight: 130, overflowY: 'auto', boxShadow: 'none' }}>
                {existingSubs.map((s) => (
                  <label key={s.id} className="flex" style={{ padding: '5px 4px', cursor: 'pointer' }}>
                    <input type="checkbox" className="check" checked={form.copy_to_subproject_ids.includes(s.id)}
                      onChange={(e) => setForm({ ...form, copy_to_subproject_ids: e.target.checked ? [...form.copy_to_subproject_ids, s.id] : form.copy_to_subproject_ids.filter((x) => x !== s.id) })} />
                    <span>{s.name}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      </Modal>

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
              No budget heads exist yet. Create them in <Link className="hl-link" href="/settings/wbs?tab=heads">Settings → Budget Heads</Link> first.
            </div>
          ) : (() => {
            const allHeads = options.budget_head || [];
            const q = String(btMapModal.search || '').trim().toLowerCase();
            const filtered = allHeads.filter((h) => String(h.label || '').toLowerCase().includes(q));
            const selMapIds = btMapModal.headIds.map(Number);
            const allSelected = allHeads.length > 0 && selMapIds.length === allHeads.length;
            return (
              <div className={`field${btMapModal.error ? ' has-error' : ''}`}>
                <div className="flex-between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 4 }}>
                  <input className="input sm" type="search" style={{ flex: '1 1 200px' }} placeholder="Search budget heads…"
                    value={btMapModal.search} onChange={(e) => setBtMapModal((prev) => (prev ? { ...prev, search: e.target.value } : prev))} />
                  <div className="flex" style={{ gap: 6 }}>
                    <span className="hint">{selMapIds.length} selected</span>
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
                      <input type="checkbox" className="check" checked={selMapIds.includes(Number(h.id))}
                        onChange={(e) => {
                          const next = new Set(selMapIds);
                          if (e.target.checked) next.add(Number(h.id)); else next.delete(Number(h.id));
                          setBtMapModal((prev) => (prev ? { ...prev, headIds: [...next], error: '' } : prev));
                        }} />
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
    </>
  );
}
