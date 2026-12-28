'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { useEffect, useState, useCallback, useRef } from 'react';
import AppShell from '@/components/AppShell';
import { apiGet, apiPost, apiDelete } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';
import { confirmAction } from '@/lib/sweet-alert';
import { IcTrash } from '@/components/Icons';

export default function ApprovalFlowPage({ embedded = false, defaultProjectId = '', defaultSubprojectId = '' } = {}) {
  const { user } = useAuth();
  const toast = useToast();
  const [projects, setProjects] = useState([]);
  const [projectId, setProjectId] = useState(defaultProjectId ? String(defaultProjectId) : '');
  const [subs, setSubs] = useState([]);
  const [subprojectId, setSubprojectId] = useState(defaultSubprojectId ? String(defaultSubprojectId) : ''); // '' = project-level
  const [users, setUsers] = useState([]);
  const [flow, setFlow] = useState(null);
  const [inherited, setInherited] = useState(false);
  const [levels, setLevels] = useState([{ user_id: '', designation: '', time_limit: 1, time_unit: 'days' }]);
  const [approvalRequired, setApprovalRequired] = useState(true);
  const [flowError, setFlowError] = useState('');
  const [busy, setBusy] = useState(false);
  const optionSearchTimers = useRef({});
  const optionSearchSequence = useRef({});
  const canManage = hasPerm(user, 'approval_flows', 'manage');

  useEffect(() => {
    (async () => {
      try {
        const [projectResult, userResult, selectedProjectResult] = await Promise.all([
          apiGet('/projects?page=1&per_page=100'),
          apiGet('/users?user_type=team&page=1&per_page=100'),
          defaultProjectId ? apiGet(`/projects?id=${defaultProjectId}&page=1&per_page=1`) : Promise.resolve(null),
        ]);
        const projectRows = [...(projectResult.data || [])];
        const selectedProject = selectedProjectResult?.data?.[0];
        if (selectedProject && !projectRows.some((project) => Number(project.id) === Number(selectedProject.id))) {
          projectRows.unshift(selectedProject);
        }
        setProjects(projectRows);
        setUsers((userResult.data || []).filter((x) => ['employee', 'admin'].includes(x.user_type)));
        if (defaultProjectId) setProjectId(String(defaultProjectId));
        else if (projectRows[0]) setProjectId(String(projectRows[0].id));
      } catch (e) { toast(errMsg(e), 'err'); }
    })();
  }, [defaultProjectId, toast]);

  useEffect(() => {
    if (!projectId) return;
    const loadSubs = async () => {
      try {
        const [result, selectedResult] = await Promise.all([
          apiGet(`/subprojects?project_id=${projectId}&page=1&per_page=100`),
          defaultSubprojectId
            ? apiGet(`/subprojects?id=${defaultSubprojectId}&project_id=${projectId}&page=1&per_page=1`)
            : Promise.resolve(null),
        ]);
        const rows = [...(result.data || [])];
        const selectedSubproject = selectedResult?.data?.[0];
        if (selectedSubproject && !rows.some((subproject) => Number(subproject.id) === Number(selectedSubproject.id))) {
          rows.unshift(selectedSubproject);
        }
        setSubs(rows);
      } catch (e) { toast(errMsg(e), 'err'); }
    };
    loadSubs();
  }, [defaultSubprojectId, projectId, toast]);

  useEffect(() => () => {
    Object.values(optionSearchTimers.current).forEach(clearTimeout);
  }, []);

  const searchOptions = (key, endpoint, query, setter, selectedIds = [], filters = {}) => {
    clearTimeout(optionSearchTimers.current[key]);
    const sequence = (optionSearchSequence.current[key] || 0) + 1;
    optionSearchSequence.current[key] = sequence;
    optionSearchTimers.current[key] = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ page: '1', per_page: '100', ...filters });
        if (query.trim()) params.set('search', query.trim());
        const result = await apiGet(`${endpoint}?${params}`, { silent: true });
        if (optionSearchSequence.current[key] !== sequence) return;
        const rows = result.data || [];
        const preserveIds = new Set(selectedIds.map(String));
        setter((previous) => {
          const preserved = previous.filter((row) => preserveIds.has(String(row.id)) && !rows.some((item) => String(item.id) === String(row.id)));
          return [...preserved, ...rows];
        });
      } catch (e) { toast(errMsg(e), 'err'); }
    }, 250);
  };

  const loadFlow = useCallback(async () => {
    if (!projectId) return;
    try {
      const qs = new URLSearchParams({ project_id: projectId });
      if (subprojectId) qs.set('subproject_id', subprojectId);
      const d = await apiGet(`/approval-flows?${qs}`);
      setFlow(d.flow);
      setInherited(d.inherited_from_project);
      setApprovalRequired(d.flow ? d.flow.approval_required !== false : true);
      const nextLevels = d.flow?.levels?.length ? d.flow.levels.map((l) => ({ user_id: l.user_id, designation: l.designation || '', time_limit: l.time_limit, time_unit: l.time_unit })) : [{ user_id: '', designation: '', time_limit: 1, time_unit: 'days' }];
      setLevels(nextLevels);
      const userIds = nextLevels.map((level) => level.user_id).filter(Boolean);
      if (userIds.length) {
        const params = new URLSearchParams({ user_type: 'team', ids: userIds.join(','), page: '1', per_page: '100' });
        apiGet(`/users?${params}`, { silent: true })
          .then((result) => setUsers((previous) => [...previous, ...(result.data || []).filter((item) => !previous.some((row) => Number(row.id) === Number(item.id)))]))
          .catch((e) => toast(errMsg(e), 'err'));
      }
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [projectId, subprojectId, toast]);

  useEffect(() => { loadFlow(); }, [loadFlow]);

  const save = async () => {
    setFlowError('');
    const clean = approvalRequired ? levels.filter((l) => l.user_id) : [];
    if (approvalRequired && clean.length === 0) {
      const msg = 'Add at least one approver or mark approval as not required.';
      setFlowError(msg);
      toast(msg, 'err');
      return;
    }
    const seen = new Set();
    for (const l of clean) {
      const uid = Number(l.user_id);
      if (seen.has(uid)) {
        const msg = 'The same person cannot be assigned to multiple approval levels.';
        setFlowError(msg);
        toast(msg, 'err');
        return;
      }
      seen.add(uid);
    }
    setBusy(true);
    try {
      await apiPost('/approval-flows', {
        project_id: Number(projectId),
        subproject_id: subprojectId ? Number(subprojectId) : null,
        approval_required: approvalRequired,
        levels: clean.map((l) => ({ ...l, user_id: Number(l.user_id), time_limit: Number(l.time_limit) })),
      });
      toast('Approval sequence saved');
      await loadFlow();
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const remove = async () => {
    if (!flow || !(await confirmAction('Remove this approval sequence?', { confirmText: 'Remove', danger: true }))) return;
    try { await apiDelete(`/approval-flows/${flow.id}`); toast('Removed'); await loadFlow(); } catch (e) { toast(errMsg(e), 'err'); }
  };

  const activeSub = subprojectId ? subs.find((s) => String(s.id) === String(subprojectId)) : null;
  const assignedMemberIds = activeSub?.members?.length ? new Set(activeSub.members.map((m) => Number(m.id))) : null;
  const eligibleUsers = assignedMemberIds ? users.filter((u) => assignedMemberIds.has(Number(u.id))) : users;
  const approverChoices = (levelUserId) => {
    if (!assignedMemberIds) return users;
    return users.filter((u) => assignedMemberIds.has(Number(u.id)) || (levelUserId && Number(u.id) === Number(levelUserId)));
  };
  const userMeta = (u) => {
    if (!u) return { role: '', dept: '', desig: '' };
    const role = typeof u.role === 'object' ? (u.role?.name || '') : (u.role || '');
    const dept = typeof u.department === 'object' ? (u.department?.name || '') : (u.department || '');
    const desig = typeof u.designation === 'object' ? (u.designation?.name || '') : (u.designation || '');
    return { role, dept, desig };
  };

  const updateLevel = (i, patch) => {
    setLevels(levels.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
    setFlowError('');
  };
  const addLevel = () => {
    setLevels([...levels, { user_id: '', designation: '', time_limit: 1, time_unit: 'days' }]);
    setFlowError('');
  };
  const removeLevel = (i) => {
    setLevels(levels.filter((_, idx) => idx !== i));
    setFlowError('');
  };

  const scopeLabel = subprojectId ? `Tower: ${subs.find((s) => String(s.id) === subprojectId)?.name}` : 'Project-level (default for all towers)';

  const content = (
    <>
      {!embedded && (
        <div className="page-head">
          <h1>Bill Approval Sequence</h1>
          <span className="sub">Define who approves abstracts, in order, and how long each level may take</span>
        </div>
      )}

      <div className="card card-pad mb14">
        <div className="form-grid">
          {!embedded && (
            <div className="field">
              <label>Project</label>
              <SearchableSelect
                className="input"
                value={projectId}
                onChange={(e) => { setProjectId(e.target.value); setSubprojectId(''); }}
                onSearchQuery={(query) => searchOptions('projects', '/projects', query, setProjects, [projectId])}
              >
                {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </SearchableSelect>
            </div>
          )}
          {!defaultSubprojectId && (
            <div className="field">
              <label>Applies to</label>
              <SearchableSelect
                className="input"
                value={subprojectId}
                onChange={(e) => setSubprojectId(e.target.value)}
                onSearchQuery={(query) => searchOptions('subprojects', '/subprojects', query, setSubs, [subprojectId], { project_id: projectId })}
              >
                <option value="">Project-level (all towers without a specific flow)</option>
                {subs.map((s) => <option key={s.id} value={s.id}>Tower: {s.name}</option>)}
              </SearchableSelect>
            </div>
          )}
        </div>
        {!defaultSubprojectId && (
          <div className="hint mt8">
            Create a <b>project-level</b> sequence once; then provision a <b>tower-level</b> sequence for any tower that needs a different chain (it overrides the project one).
          </div>
        )}
      </div>

      <div className="card card-pad">
        <div className="flex-between mb14">
          <div>
            <h3 className="card-title">{scopeLabel}</h3>
            <div className="card-sub" style={{ margin: 0 }}>
              {flow ? (flow.approval_required === false ? 'Approval not required (skipped)' : `${flow.levels.length} level(s) configured`) : 'No sequence configured yet'}
              {inherited && <span className="pill amber" style={{ marginLeft: 8 }}>inherited from project-level</span>}
            </div>
          </div>
          {flow && canManage && <button type="button" className="btn sm danger icon-action" aria-label="Remove approval sequence" title="Remove approval sequence" onClick={remove}><IcTrash /></button>}
        </div>

        {canManage && (
          <div className="flex mb14" style={{ gap: 18, flexWrap: 'wrap' }}>
            <label className="flex" style={{ gap: 7, cursor: 'pointer', fontWeight: 600, fontSize: 13.5 }}>
              <input type="radio" name="flow_approval_required" checked={approvalRequired} onChange={() => setApprovalRequired(true)} />
              <span>Approval required</span>
            </label>
            <label className="flex" style={{ gap: 7, cursor: 'pointer', fontWeight: 600, fontSize: 13.5 }}>
              <input type="radio" name="flow_approval_required" checked={!approvalRequired} onChange={() => setApprovalRequired(false)} />
              <span>Approval not required (skip)</span>
            </label>
          </div>
        )}

        {!approvalRequired ? (
          <div className="hint mb14">Abstracts and bills for this scope will be auto-approved on submit without an approval sequence.</div>
        ) : levels.map((l, i) => {
          const choices = approverChoices(l.user_id);
          return (
            <div key={i} className="card" style={{ boxShadow: 'none', padding: '8px 12px', marginBottom: 8 }}>
              <div className="approval-level-row" style={{ alignItems: 'center' }}>
                <div className="approval-level-badge" style={{ display: 'flex', alignItems: 'center' }}>
                  <span className="pill amber" style={{ fontSize: 12, padding: '4px 10px' }}>L{i + 1}</span>
                </div>
                <div style={{ minWidth: 0 }}>
                  <SearchableSelect
                    className="input sm"
                    aria-label={`Approver for level ${i + 1}`}
                    value={l.user_id}
                    disabled={!canManage}
                    onSearchQuery={(query) => searchOptions('users', '/users', query, setUsers, levels.map((level) => level.user_id).filter(Boolean), { user_type: 'team' })}
                    onChange={(e) => {
                      const uid = e.target.value;
                      const picked = users.find((u) => String(u.id) === String(uid));
                      const pm = userMeta(picked);
                      updateLevel(i, { user_id: uid, designation: pm.desig || pm.role || '' });
                    }}
                  >
                    <option value="">Select approver…</option>
                    {choices.map((u) => {
                      const takenIdx = levels.findIndex((other, otherIdx) => otherIdx !== i && other.user_id && Number(other.user_id) === Number(u.id));
                      const um = userMeta(u);
                      const info = [um.role, um.dept, um.desig].filter(Boolean).join(' · ');
                      const base = info ? `${u.name} (${info})` : u.name;
                      const label = takenIdx >= 0 ? `${base} — L${takenIdx + 1}` : base;
                      return <option key={u.id} value={u.id} disabled={takenIdx >= 0}>{label}</option>;
                    })}
                  </SearchableSelect>
                </div>
                <input className="input sm" type="number" min="1" aria-label="Time allowed" disabled={!canManage} value={l.time_limit} onChange={(e) => updateLevel(i, { time_limit: e.target.value })} />
                <SearchableSelect className="input sm" aria-label="Time unit" disabled={!canManage} value={l.time_unit} onChange={(e) => updateLevel(i, { time_unit: e.target.value })}>
                  <option value="hours">Hours</option>
                  <option value="days">Days</option>
                </SearchableSelect>
                <div>{canManage && levels.length > 1 && <button type="button" className="btn xs danger icon-action" aria-label={`Remove approval level ${i + 1}`} title={`Remove approval level ${i + 1}`} onClick={() => removeLevel(i)}><IcTrash /></button>}</div>
              </div>
            </div>
          );
        })}

        {flowError && <div className="field-error mb14" role="alert">{flowError}</div>}

        {canManage && (
          <div className="flex">
            {approvalRequired && (
              <button className="btn" disabled={eligibleUsers.length > 0 && levels.length >= eligibleUsers.length}
                title={eligibleUsers.length > 0 && levels.length >= eligibleUsers.length ? 'All assigned members are already assigned a level' : undefined}
                onClick={addLevel}>
                + Add level
              </button>
            )}
            <div style={{ flex: 1 }} />
            <button className="btn primary" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : 'Save sequence'}</button>
          </div>
        )}
      </div>
    </>
  );

  return embedded ? content : <AppShell title="Approval Sequence" crumbs={<><b>Home</b> • Approval Sequence</>}>{content}</AppShell>;
}
