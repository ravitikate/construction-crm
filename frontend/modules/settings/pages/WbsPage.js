'use client';

import { Fragment, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import AppShell from '@/components/AppShell';
import MasterList from '@/components/MasterList';
import Modal from '@/components/Modal';
import SearchableSelect from '@/components/SearchableSelect';
import PaginationControls from '@/components/PaginationControls';
import { useExpandableRows, RowToggle } from '@/components/DataTableControls';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { loadOptions, useOptions } from '@/lib/options';
import { confirmAction } from '@/lib/sweet-alert';
import { IcCheck, IcChevron, IcEdit, IcPlus, IcTrash, IcX } from '@/components/Icons';

const INDENT = 26;

/** The code after the last one in the list: PL0001-Bldg-2 → PL0001-Bldg-3. */
const nextCode = (rows, first = '') => {
  const last = rows[rows.length - 1]?.code.match(/^(.*?)(\d+)$/);
  return last ? last[1] + String(Number(last[2]) + 1).padStart(last[2].length, '0') : first;
};

/** The part of a code below its parent: PL0001-Bldg-1.2 under PL0001-Bldg-1 → 2. */
const tailOf = (code, parent) => (parent ? code.split('.').slice(parent.code.split('.').length).join('.') : code);

/** How many codes sit below the row at this position (the list is in tree order). */
const countBelow = (rows, index) => {
  let end = index + 1;
  while (rows[end]?.depth > rows[index].depth) end += 1;
  return end - index - 1;
};

export default function WbsPage() {
  return (
    <AppShell title="Settings" crumbs={<><b>Home</b> • Settings • <b>Budget Heads &amp; WBS</b></>}>
      <div className="page-head">
        <div>
          <h1>Budget Heads &amp; WBS</h1>
          <span className="sub">Create the budget heads, then give each head its WBS codes tower by tower. Budgets, work orders and purchase orders suggest them.</span>
        </div>
      </div>
      <Suspense><Tabs /></Suspense>
    </AppShell>
  );
}

/** The open tab is part of the address (?tab=wbs), so reloading the page stays on it. */
function Tabs() {
  const rawTab = useSearchParams().get('tab');
  const tab = rawTab === 'wbs' ? 'wbs' : rawTab === 'building-types' ? 'building-types' : 'heads';
  const [place, setPlace] = useState({ projectId: '', towerId: '' }); // here, so that it survives switching tabs

  return (
    <>
      <div className="tabs">
        {[['heads', 'Budget Heads'], ['wbs', 'WBS Codes'], ['building-types', 'Building Type Heads']].map(([key, label]) => (
          <button key={key} className={tab === key ? 'on' : ''} onClick={() => window.history.replaceState(null, '', `?tab=${key}`)}>{label}</button>
        ))}
      </div>
      {tab === 'wbs' ? <WbsCodes place={place} setPlace={setPlace} />
        : tab === 'building-types' ? <BuildingTypeHeads />
        : <MasterList type="budget_head" one="budget head" hint="Heads such as Earth Work or Reinforcement Steel. They are offered on budget lines and for top-level WBS codes." />}
    </>
  );
}

function BuildingTypeHeads() {
  const toast = useToast();
  const options = useOptions();
  const buildingTypes = options.building_type || [];
  const budgetHeads = options.budget_head || [];
  const [map, setMap] = useState({});
  const [towers, setTowers] = useState([]);
  const [towerMeta, setTowerMeta] = useState(null);
  const [towerPage, setTowerPage] = useState(1);
  const [towerSearch, setTowerSearch] = useState('');
  const [selectedId, setSelectedId] = useState('');
  const [checked, setChecked] = useState([]);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const data = await apiGet('/settings/building-type-heads');
      setMap(data || {});
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  useEffect(() => {
    if (!selectedId) { setTowers([]); setTowerMeta(null); return; }
    const params = new URLSearchParams({
      page: String(towerPage),
      per_page: '50',
      building_type_id: selectedId,
    });
    if (towerSearch) params.set('search', towerSearch);
    apiGet(`/subprojects?${params}`)
      .then((result) => {
        setTowers(result.data || []);
        setTowerMeta(result);
      })
      .catch((e) => toast(errMsg(e), 'err'));
  }, [selectedId, towerPage, towerSearch, toast]);

  useEffect(() => {
    if (!selectedId && buildingTypes.length) {
      setSelectedId(String(buildingTypes[0].id));
    }
  }, [buildingTypes, selectedId]);

  useEffect(() => {
    if (!selectedId) { setChecked([]); return; }
    setChecked((map[selectedId] || map[Number(selectedId)] || []).map(Number));
  }, [selectedId, map]);

  const toggleHead = (headId) => {
    const id = Number(headId);
    setChecked((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const save = async () => {
    if (!selectedId || busy) return;
    setBusy(true);
    try {
      const res = await apiPut(`/settings/building-type-heads/${selectedId}`, { budget_head_ids: checked });
      setMap((prev) => ({ ...prev, [selectedId]: res.budget_head_ids || checked }));
      toast('Default budget heads saved');
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const syncTowerToBuildingType = async (tower) => {
    if (!tower?.id || busy) return;
    const savedIds = (map[selectedId] || map[Number(selectedId)] || []).map(Number);
    if (savedIds.length === 0) {
      toast('Select and save at least one budget head for this building type first.', 'err');
      return;
    }
    setBusy(true);
    try {
      const res = await apiPut('/settings/wbs/budget-heads', {
        subproject_id: Number(tower.id),
        budget_head_ids: savedIds,
      });
      const nextIds = (res.budget_head_ids || savedIds).map(Number);
      setTowers((prev) => prev.map((t) => (Number(t.id) === Number(tower.id) ? { ...t, budget_head_ids: nextIds } : t)));
      toast(`${tower.name} synced with building type heads`);
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  if (!buildingTypes.length) {
    return (
      <div className="card"><div className="empty">No building types yet. Add them in <Link href="/settings/masters">Settings → Masters → Building Types</Link>.</div></div>
    );
  }

  const headLabel = (id) => budgetHeads.find((h) => Number(h.id) === Number(id))?.label || `Head #${id}`;
  const selectedBtName = buildingTypes.find((bt) => String(bt.id) === String(selectedId))?.label || 'this building type';
  const savedChecked = (map[selectedId] || map[Number(selectedId)] || []).map(Number);
  const matchingTowers = towers;
  const hasUnsaved = savedChecked.length !== checked.length || savedChecked.some((id) => !checked.includes(id));

  return (
    <div className="card card-pad">
      <div className="flex-between mb14" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div className="field" style={{ minWidth: 260, flex: '0 1 320px' }}>
          <label>Building type</label>
          <SearchableSelect className="input" aria-label="Building type" value={selectedId} onChange={(e) => { setSelectedId(e.target.value); setTowerPage(1); }}>
            {buildingTypes.map((bt) => <option key={bt.id} value={bt.id}>{bt.label}</option>)}
          </SearchableSelect>
        </div>
        <button type="button" className="btn primary" disabled={busy || !selectedId} onClick={save}>
          {busy ? <span className="spinner" /> : 'Save mapping'}
        </button>
      </div>
      <div className="card-sub" style={{ marginBottom: 12 }}>
        Select the budget heads that should be pre-checked when creating a new tower of this building type.
      </div>
      {!budgetHeads.length ? (
        <div className="empty">Add budget heads in the Budget Heads tab first.</div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: 10 }}>
          {budgetHeads.map((head) => (
            <label key={head.id} className="card card-pad flex" style={{ gap: 10, padding: '10px 14px', boxShadow: 'none', cursor: 'pointer', margin: 0 }}>
              <input type="checkbox" className="check" checked={checked.includes(Number(head.id))} onChange={() => toggleHead(head.id)} />
              <span style={{ fontWeight: 600, fontSize: 13.5 }}>{head.label}</span>
            </label>
          ))}
        </div>
      )}

      {selectedId && (
        <div style={{ marginTop: 18, paddingTop: 14, borderTop: '1px solid var(--border)' }}>
          <div className="flex-between mb8" style={{ flexWrap: 'wrap', gap: 8 }}>
            <strong style={{ fontSize: 13.5 }}>Towers using {selectedBtName}</strong>
            {hasUnsaved && <span className="hint" style={{ color: 'var(--amber)' }}>Save mapping above before syncing towers.</span>}
          </div>
          <input
            className="input"
            style={{ width: 240, marginBottom: 10 }}
            placeholder="Search towers…"
            value={towerSearch}
            onChange={(event) => { setTowerSearch(event.target.value); setTowerPage(1); }}
          />
          {matchingTowers.length > 0 ? <div style={{ display: 'grid', gap: 8 }}>
            {matchingTowers.map((t) => {
              const tIds = (t.budget_head_ids || []).map(Number).filter(Boolean);
              const extraOnTower = tIds.filter((id) => !savedChecked.includes(id));
              const missingOnTower = savedChecked.filter((id) => !tIds.includes(id));
              const isMatched = extraOnTower.length === 0 && missingOnTower.length === 0 && tIds.length > 0;
              return (
                <div key={t.id} className="card card-pad flex-between" style={{ boxShadow: 'none', padding: '10px 14px', gap: 10, flexWrap: 'wrap' }}>
                  <div>
                    <div className="flex" style={{ gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: 13.5 }}>{t.project?.name ? `${t.project.name} — ` : ''}{t.name}</strong>
                      {isMatched ? <span className="pill green">Matched</span> : <span className="pill amber">Mismatch</span>}
                    </div>
                    {!isMatched && (
                      <div className="hint" style={{ marginTop: 4 }}>
                        {tIds.length === 0 && <span>No budget heads assigned to this tower yet. </span>}
                        {extraOnTower.length > 0 && <span>Not in {selectedBtName}: <b>{extraOnTower.map(headLabel).join(', ')}</b>. </span>}
                        {missingOnTower.length > 0 && <span>Missing on tower: <b>{missingOnTower.map(headLabel).join(', ')}</b>.</span>}
                      </div>
                    )}
                  </div>
                  {!isMatched && savedChecked.length > 0 && (
                    <button type="button" className="btn xs primary" disabled={busy || hasUnsaved} onClick={() => syncTowerToBuildingType(t)}>
                      Sync tower
                    </button>
                  )}
                </div>
              );
            })}
          </div> : <div className="empty">No towers match this building type and search.</div>}
          <PaginationControls meta={towerMeta} itemCount={matchingTowers.length} onPageChange={setTowerPage} />
        </div>
      )}
    </div>
  );
}

function WbsCodes({ place: { projectId, towerId }, setPlace }) {
  const toast = useToast();
  const opts = useOptions();
  const heads = opts.budget_head || [];
  const buildingTypes = opts.building_type || [];
  const [projects, setProjects] = useState([]);
  const [towers, setTowers] = useState(null); // null until loaded
  const [btHeads, setBtHeads] = useState({}); // building_type_id -> [budget_head_id]
  const [list, setList] = useState(null); // null until loaded
  const [closed, setClosed] = useState([]); // ids of rows whose sub-codes are hidden
  const rowExp = useExpandableRows();
  const [top, setTop] = useState({ head: '', code: null, description: '' }); // new top-level code; code null = suggested
  const [draft, setDraft] = useState(null); // sub-code being added, or row being edited: { row?, parent?, code, text, head }
  const [assignModal, setAssignModal] = useState(null); // null | { headIds: number[], search: string, error: string }
  const [busy, setBusy] = useState(false);
  const textRef = useRef(null);
  const shownTower = useRef(null);

  const { codes, unlisted } = list || { codes: [], unlisted: 0 };

  useEffect(() => {
    apiGet('/projects?page=1&per_page=100')
      .then(({ data }) => {
        setProjects(data);
        if (data.length) setPlace((p) => (p.projectId ? p : { projectId: data[0].id, towerId: '' }));
        else setTowers([]);
      })
      .catch((e) => toast(errMsg(e), 'err'));
    apiGet('/settings/building-type-heads')
      .then((data) => setBtHeads(data || {}))
      .catch(() => {});
  }, [setPlace, toast]);

  useEffect(() => {
    if (!projectId) return undefined;
    let active = true;
    setTowers(null);
    apiGet(`/subprojects?project_id=${projectId}&page=1&per_page=100`)
      .then(({ data }) => { if (active) { setTowers(data); setPlace((p) => ({ ...p, towerId: p.towerId || data[0]?.id || '' })); } })
      .catch((e) => toast(errMsg(e), 'err'));
    return () => { active = false; };
  }, [projectId, setPlace, toast]);

  const load = useCallback(async () => {
    if (!towerId) return;
    try {
      const result = await apiGet(`/settings/wbs?subproject_id=${towerId}`);
      if (shownTower.current === towerId) setList(result); // drop a late answer for a tower that was left
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [towerId, toast]);

  useEffect(() => { shownTower.current = towerId; setList(null); setTop({ head: '', code: null, description: '' }); setDraft(null); load(); }, [towerId, load]);

  /** Saves one change and reloads the list; resolves to whether it worked. */
  const save = async (request, message) => {
    if (busy) return false;
    setBusy(true);
    try { await request(); toast(message); await load(); return true; } catch (e) { toast(errMsg(e), 'err'); return false; } finally { setBusy(false); }
  };

  const headLabelById = (id) => heads.find((h) => Number(h.id) === Number(id))?.label || `Head #${id}`;
  const topCode = top.code ?? nextCode(codes.filter((c) => c.depth === 0));
  const selectedProject = projects.find((p) => String(p.id) === String(projectId));
  const selectedTower = towers?.find((t) => String(t.id) === String(towerId));
  const towerHeadIds = (selectedTower?.budget_head_ids || []).map(Number).filter(Boolean);
  const projectHeadIds = (selectedProject?.budget_head_ids || []).map(Number).filter(Boolean);
  const allowedHeadIds = towerHeadIds.length > 0 ? towerHeadIds : projectHeadIds;
  const assignedHeads = heads.filter((h) => allowedHeadIds.includes(Number(h.id)));
  const hasAssignedHeads = allowedHeadIds.length > 0;

  const projectBtId = selectedProject?.building_type_id ? Number(selectedProject.building_type_id) : null;
  const towerBtId = selectedTower?.building_type_id ? Number(selectedTower.building_type_id) : null;
  const effectiveBtId = projectBtId || towerBtId;
  const towerBtName = effectiveBtId ? (buildingTypes.find((bt) => Number(bt.id) === effectiveBtId)?.label || `Building type #${effectiveBtId}`) : null;
  const btMappedHeadIds = effectiveBtId ? (btHeads[effectiveBtId] || btHeads[String(effectiveBtId)] || []).map(Number).filter(Boolean) : [];
  const hasBtMapping = !!effectiveBtId && btMappedHeadIds.length > 0;

  // Top-level WBS codes grouped by budget head to detect duplicates & missing codes.
  const topLevelCodes = codes.filter((c) => c.depth === 0);
  const codesByHead = {};
  topLevelCodes.forEach((c) => {
    if (c.budget_head_id === null || c.budget_head_id === undefined) return;
    const key = Number(c.budget_head_id);
    if (!codesByHead[key]) codesByHead[key] = [];
    codesByHead[key].push(c);
  });
  const duplicateHeadGroups = Object.entries(codesByHead).filter(([, items]) => items.length > 1);
  const duplicateHeadIdSet = new Set(duplicateHeadGroups.map(([id]) => Number(id)));
  const headsMissingWbs = assignedHeads.filter((h) => !codesByHead[Number(h.id)]);
  const unassignedWbsCodes = topLevelCodes.filter((c) => c.budget_head_id && !allowedHeadIds.includes(Number(c.budget_head_id)));
  const assignedOutsideBt = hasBtMapping ? allowedHeadIds.filter((id) => !btMappedHeadIds.includes(Number(id))) : [];
  const btMissingOnTower = hasBtMapping ? btMappedHeadIds.filter((id) => !allowedHeadIds.includes(Number(id))) : [];

  const rowById = {};
  codes.forEach((c) => { rowById[c.id] = c; });

  const addTop = async () => {
    if (!hasAssignedHeads || !top.head || !topCode.trim()) return;
    const body = { subproject_id: towerId, code: topCode.trim(), budget_head_id: top.head };
    if (top.description.trim()) body.description = top.description.trim();
    const done = await save(() => apiPost('/settings/wbs', body), `${topCode.trim()} added`);
    if (done) setTop({ head: '', code: null, description: '' });
  };

  const openAssignModal = () => {
    setAssignModal({
      headIds: [...allowedHeadIds],
      buildingTypeId: effectiveBtId ? String(effectiveBtId) : '',
      search: '',
      error: '',
      btError: '',
    });
  };

  const saveAssignedHeads = async () => {
    if (!assignModal || !towerId || busy) return;
    const modalBtId = effectiveBtId || (assignModal.buildingTypeId ? Number(assignModal.buildingTypeId) : null);
    if (!modalBtId && buildingTypes.length > 0) {
      setAssignModal((prev) => (prev ? { ...prev, btError: 'Select a building type first.' } : prev));
      return;
    }
    if (assignModal.headIds.length === 0) {
      setAssignModal((prev) => (prev ? { ...prev, error: 'Select at least one budget head.' } : prev));
      return;
    }
    setBusy(true);
    try {
      const payload = {
        subproject_id: Number(towerId),
        budget_head_ids: assignModal.headIds,
      };
      if (!effectiveBtId && modalBtId) payload.building_type_id = modalBtId;
      const res = await apiPut('/settings/wbs/budget-heads', payload);
      const savedIds = (res.budget_head_ids || assignModal.headIds).map(Number);
      const savedBtId = res.building_type_id ? Number(res.building_type_id) : modalBtId;
      setTowers((prev) => (prev || []).map((t) => (
        String(t.id) === String(towerId)
          ? { ...t, budget_head_ids: savedIds, building_type_id: t.building_type_id || savedBtId }
          : t
      )));
      if (savedBtId && !projectBtId) {
        setProjects((prev) => prev.map((p) => (
          String(p.id) === String(projectId) ? { ...p, building_type_id: savedBtId } : p
        )));
      }
      setTop((prev) => (prev.head && !savedIds.includes(Number(prev.head)) ? { ...prev, head: '' } : prev));
      setAssignModal(null);
      toast('Budget heads assigned');
    } catch (e) {
      const msg = errMsg(e);
      const btErr = e?.errors?.building_type_id?.[0] || '';
      setAssignModal((prev) => (prev ? { ...prev, error: btErr ? '' : msg, btError: btErr } : prev));
      toast(msg, 'err');
    } finally { setBusy(false); }
  };

  const addUsed = async () => {
    if (await save(() => apiPost('/settings/wbs/add-used', { subproject_id: towerId }), 'Added')) loadOptions(true);
  };

  const startAdd = (parent) => { setClosed(closed.filter((id) => id !== parent.id)); setDraft({ parent, code: null, text: '' }); };
  const startEdit = (row) => {
    const parent = codes.find((c) => c.id === row.parent_id);
    setDraft({ row, parent, code: tailOf(row.code, parent), text: row.description || '', head: row.budget_head_id });
  };

  const draftCode = draft && (draft.code ?? tailOf(nextCode(codes.filter((c) => c.parent_id === draft.parent.id), `${draft.parent.code}.1`), draft.parent));
  const draftReady = draft && draftCode.trim() && (draft.parent ? draft.text.trim() : draft.head);
  const saveDraft = async () => {
    if (!draftReady) return;
    const { row, parent, text, head } = draft;
    const code = parent ? `${parent.code}.${draftCode.trim()}` : draftCode.trim();
    const body = parent
      ? { code, description: text.trim() }
      : { code, budget_head_id: head, description: text.trim() || null };
    const done = await save(
      () => (row ? apiPut(`/settings/wbs/${row.id}`, body) : apiPost('/settings/wbs', { subproject_id: towerId, ...body })),
      row ? 'Saved' : `${code} added`,
    );
    if (!done) return;
    setDraft(row ? null : { parent, code: null, text: '' }); // stay open for the next sub-code
    textRef.current?.focus();
  };

  const del = async (row) => {
    const below = countBelow(codes, codes.indexOf(row));
    const message = `Delete ${row.code}${below ? ` and the ${below} code${below > 1 ? 's' : ''} below it` : ''}?`;
    if (!(await confirmAction(message, { confirmText: 'Delete', danger: true }))) return;
    if (await save(() => apiDelete(`/settings/wbs/${row.id}`), 'Deleted')) setDraft(null);
  };

  // Rows on screen: skip everything below a closed row, and put the "new sub-code" row after its future siblings
  // (it hides along with its parent).
  const rows = [];
  let hiddenBelow = Infinity;
  codes.forEach((row) => {
    if (row.depth > hiddenBelow) return;
    hiddenBelow = closed.includes(row.id) ? row.depth : Infinity;
    rows.push(row);
  });
  const at = draft && !draft.row ? rows.findIndex((row) => row.id === draft.parent.id) : -1;
  if (at >= 0) rows.splice(at + countBelow(rows, at) + 1, 0, { id: 'new', depth: draft.parent.depth + 1, used_in: [] });
  const parents = codes.filter((row, i) => codes[i + 1]?.depth > row.depth).map((row) => row.id);
  const anyClosed = parents.some((id) => closed.includes(id));
  const toggle = (id) => setClosed(closed.includes(id) ? closed.filter((x) => x !== id) : [...closed, id]);
  const onDraftKey = (e) => { if (e.key === 'Enter') saveDraft(); if (e.key === 'Escape') setDraft(null); };

  const towerName = selectedTower?.name;
  const hasConflicts = duplicateHeadGroups.length > 0 || unassignedWbsCodes.length > 0 || assignedOutsideBt.length > 0 || btMissingOnTower.length > 0;
  const topHeadBlocked = !!top.head && !!codesByHead[Number(top.head)];

  return (
    <>
      <div className="card card-pad" style={{ marginBottom: 14 }}>
        <div className="flex" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="field" style={{ flex: '1 1 170px' }}><label>Project</label>
            <SearchableSelect className="input" aria-label="Project" value={projectId} onChange={(e) => setPlace({ projectId: e.target.value, towerId: '' })}>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </SearchableSelect>
          </div>
          <div className="field" style={{ flex: '1 1 130px' }}><label>Tower</label>
            <SearchableSelect className="input" aria-label="Tower" value={towerId} onChange={(e) => setPlace({ projectId, towerId: e.target.value })}>
              {(towers || []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </SearchableSelect>
          </div>
          {towerId && (
            <>
              <div className="field" style={{ flex: '1.8 1 220px' }}>
                <label className="flex-between" style={{ gap: 8 }}>
                  <span>Budget head</span>
                  <button type="button" className="hl-link" style={{ background: 'none', border: 0, padding: 0, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                    onClick={openAssignModal}>
                    Assign heads ({allowedHeadIds.length})
                  </button>
                </label>
                <SearchableSelect className="input" aria-label="Budget head" value={top.head} disabled={busy || !hasAssignedHeads}
                  onChange={(e) => setTop({ ...top, head: e.target.value })}>
                  <option value="">{hasAssignedHeads ? 'Choose a head…' : 'No heads assigned'}</option>
                  {assignedHeads.map((h) => {
                    const existing = codesByHead[Number(h.id)];
                    const label = existing ? `${h.label} (used by ${existing[0].code})` : h.label;
                    return <option key={h.id} value={h.id} disabled={!!existing}>{label}</option>;
                  })}
                </SearchableSelect>
              </div>
              <div className="field" style={{ flex: '1 1 150px' }}><label htmlFor="wbs-code">WBS code</label>
                <input id="wbs-code" className="input mono" placeholder="PL0001-Bldg-1" value={topCode} disabled={busy || !hasAssignedHeads}
                  onChange={(e) => setTop({ ...top, code: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && hasAssignedHeads && top.head && !topHeadBlocked && topCode.trim() && addTop()} />
              </div>
              <div className="field" style={{ flex: '1.5 1 180px' }}><label htmlFor="wbs-desc">Description <span className="muted" style={{ fontWeight: 400 }}>(optional)</span></label>
                <input id="wbs-desc" className="input" placeholder="e.g. Sub-structure excavation" value={top.description} disabled={busy || !hasAssignedHeads}
                  onChange={(e) => setTop({ ...top, description: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && hasAssignedHeads && top.head && !topHeadBlocked && topCode.trim() && addTop()} />
              </div>
              <button className="btn primary" disabled={busy || !hasAssignedHeads || !top.head || topHeadBlocked || !topCode.trim()} onClick={addTop}>{busy && top.head ? <span className="spinner" /> : '+ Add'}</button>
            </>
          )}
        </div>
        {towers !== null && towerId && !hasAssignedHeads && (
          <div className="flex-between" style={{ marginTop: 12, paddingTop: 10, borderTop: '1px solid var(--border)', gap: 12, flexWrap: 'wrap' }}>
            <span className="hint" style={{ color: 'var(--amber)' }}>
              No budget heads are assigned to {towerName} yet. Assign budget heads here or under <Link className="hl-link" href="/projects">Projects &amp; Towers</Link> before creating WBS codes.
            </span>
            <button type="button" className="btn sm primary" onClick={openAssignModal}>Assign budget heads</button>
          </div>
        )}
        {towers !== null && towerId && hasAssignedHeads && headsMissingWbs.length > 0 && (
          <div className="hint" style={{ marginTop: 10, paddingTop: 10, borderTop: '1px solid var(--border)' }}>
            Assigned heads still missing a WBS code ({headsMissingWbs.length}): <b>{headsMissingWbs.map((h) => h.label).join(', ')}</b>
          </div>
        )}
      </div>

      {towers !== null && towerId && list && hasConflicts && (
        <div className="card card-pad" role="alert" style={{ marginBottom: 14, borderLeft: '3px solid var(--amber)' }}>
          <div className="flex-between mb8" style={{ flexWrap: 'wrap', gap: 8 }}>
            <strong style={{ fontSize: 13.5 }}>Conflicts &amp; Issues Detected on {towerName}</strong>
            <div className="flex" style={{ gap: 6, flexWrap: 'wrap' }}>
              <button type="button" className="btn xs" onClick={openAssignModal}>Fix assigned heads</button>
              <button type="button" className="btn xs" onClick={() => window.history.replaceState(null, '', '?tab=building-types')}>Open Building Type Heads</button>
            </div>
          </div>
          <ul style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 6, fontSize: 13 }}>
            {duplicateHeadGroups.map(([headId, items]) => (
              <li key={headId}>
                <span className="pill red" style={{ marginRight: 6 }}>Duplicate head</span>
                <b>{headLabelById(headId)}</b> is used on {items.length} top-level WBS codes ({items.map((c) => c.code).join(', ')}). Keep one top-level code per head and add sub-codes under it with <b>+</b>, or edit/delete the extra row.
              </li>
            ))}
            {unassignedWbsCodes.map((c) => (
              <li key={`ua-${c.id}`}>
                <span className="pill red" style={{ marginRight: 6 }}>Not assigned</span>
                <b>{c.code}</b> uses <b>{c.head || headLabelById(c.budget_head_id)}</b>, which is not assigned to {towerName}. Assign it or update the code&apos;s head.
              </li>
            ))}
            {assignedOutsideBt.length > 0 && (
              <li>
                <span className="pill amber" style={{ marginRight: 6 }}>Building type mismatch</span>
                Assigned to {towerName} but not mapped to <b>{towerBtName}</b>: <b>{assignedOutsideBt.map(headLabelById).join(', ')}</b>.
              </li>
            )}
            {btMissingOnTower.length > 0 && (
              <li>
                <span className="pill amber" style={{ marginRight: 6 }}>Missing from tower</span>
                Mapped to <b>{towerBtName}</b> but not assigned to {towerName}: <b>{btMissingOnTower.map(headLabelById).join(', ')}</b>.
              </li>
            )}
          </ul>
        </div>
      )}

      {assignModal && (
        <Modal
          title={`Assign Budget Heads — ${towerName || 'Tower'}`}
          onClose={() => setAssignModal(null)}
          footer={
            <>
              <button type="button" className="btn" onClick={() => setAssignModal(null)}>Cancel</button>
              <button type="button" className="btn primary" disabled={busy || heads.length === 0} onClick={saveAssignedHeads}>
                {busy ? <span className="spinner" /> : 'Save heads'}
              </button>
            </>
          }
        >
          {heads.length === 0 ? (
            <div className="empty">
              No budget heads exist yet. Add them in the{' '}
              <button type="button" className="hl-link" style={{ background: 'none', border: 0, padding: 0, cursor: 'pointer' }}
                onClick={() => { setAssignModal(null); window.history.replaceState(null, '', '?tab=heads'); }}>
                Budget Heads
              </button>{' '}
              tab first.
            </div>
          ) : (() => {
            const q = String(assignModal.search || '').trim().toLowerCase();
            const selectedIds = assignModal.headIds.map(Number);
            const modalBtId = effectiveBtId || (assignModal.buildingTypeId ? Number(assignModal.buildingTypeId) : null);
            const modalBtName = modalBtId
              ? (buildingTypes.find((bt) => Number(bt.id) === modalBtId)?.label || `Building type #${modalBtId}`)
              : null;
            const modalBtMappedIds = modalBtId
              ? (btHeads[modalBtId] || btHeads[String(modalBtId)] || []).map(Number).filter(Boolean)
              : [];
            const modalHasBtMapping = !!modalBtId && modalBtMappedIds.length > 0;
            // When the project/tower (or selected building type) has mapped Building Type heads, show only those heads
            // (plus any previously assigned conflicting heads so they can be removed cleanly).
            const allowedPool = modalHasBtMapping
              ? heads.filter((h) => modalBtMappedIds.includes(Number(h.id)))
              : heads;
            const conflictingSelected = modalHasBtMapping
              ? heads.filter((h) => !modalBtMappedIds.includes(Number(h.id)) && selectedIds.includes(Number(h.id)))
              : [];
            const filtered = allowedPool.filter((h) => String(h.label || '').toLowerCase().includes(q));
            const allAllowedSelected = allowedPool.length > 0 && allowedPool.every((h) => selectedIds.includes(Number(h.id)));
            const removedWithWbs = topLevelCodes.filter((c) => c.budget_head_id && !selectedIds.includes(Number(c.budget_head_id)));
            const toggleHead = (headId, checked) => {
              const next = new Set(selectedIds);
              if (checked) next.add(Number(headId)); else next.delete(Number(headId));
              setAssignModal((prev) => (prev ? { ...prev, headIds: [...next], error: '' } : prev));
            };
            return (
              <div style={{ display: 'grid', gap: 10 }}>
                {!effectiveBtId && buildingTypes.length > 0 && (
                  <div className={`field${assignModal.btError ? ' has-error' : ''}`}>
                    <label>
                      Building type <span className="req" aria-hidden="true">*</span>
                      <span className="muted" style={{ fontWeight: 400 }}> — sets building type on {selectedProject?.name || towerName}</span>
                    </label>
                    <SearchableSelect
                      className="input"
                      aria-label="Building type"
                      value={assignModal.buildingTypeId || ''}
                      onChange={(e) => {
                        const nextBtId = e.target.value;
                        setAssignModal((prev) => (prev ? {
                          ...prev,
                          buildingTypeId: nextBtId,
                          btError: '',
                          error: '',
                        } : prev));
                      }}
                    >
                      <option value="">— Select building type —</option>
                      {buildingTypes.map((bt) => (
                        <option key={bt.id} value={bt.id}>{bt.label}</option>
                      ))}
                    </SearchableSelect>
                    {assignModal.btError && <div className="field-error" role="alert">{assignModal.btError}</div>}
                  </div>
                )}

                <div className={`field${assignModal.error ? ' has-error' : ''}`}>
                  {modalBtName ? (
                    <div className="flex-between" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
                      <span className="hint">
                        Building type: <b>{modalBtName}</b>
                        {modalHasBtMapping
                          ? ` — showing only its ${allowedPool.length} mapped budget head${allowedPool.length === 1 ? '' : 's'}.`
                          : ' — no default heads mapped yet.'}
                      </span>
                      <button type="button" className="hl-link" style={{ background: 'none', border: 0, padding: 0, fontSize: 12, fontWeight: 600, cursor: 'pointer' }}
                        onClick={() => { setAssignModal(null); window.history.replaceState(null, '', '?tab=building-types'); }}>
                        Edit {modalBtName} heads
                      </button>
                    </div>
                  ) : (
                    <div className="hint" style={{ color: 'var(--amber)', marginBottom: 6 }}>
                      Select a building type above so only matching budget heads can be assigned.
                    </div>
                  )}
                  <div className="flex-between" style={{ gap: 10, flexWrap: 'wrap', marginBottom: 4 }}>
                    <input className="input sm" type="search" style={{ flex: '1 1 200px' }} placeholder="Search budget heads…"
                      value={assignModal.search} onChange={(e) => setAssignModal((prev) => (prev ? { ...prev, search: e.target.value } : prev))} />
                    <div className="flex" style={{ gap: 6 }}>
                      <span className="hint">{selectedIds.length} selected</span>
                      {allowedPool.length > 0 && (
                        <button type="button" className="btn xs" onClick={() => setAssignModal((prev) => (prev ? {
                          ...prev,
                          headIds: allAllowedSelected ? [] : allowedPool.map((h) => Number(h.id)),
                          error: '',
                        } : prev))}>
                          {allAllowedSelected ? 'Clear all' : 'Select all'}
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="member-select-options" style={{ maxHeight: 280, border: '1px solid var(--border)', borderRadius: 8, padding: 6 }}>
                    {filtered.map((h) => {
                      const id = Number(h.id);
                      const hasWbs = !!codesByHead[id];
                      return (
                        <label key={h.id} className="member-select-option flex-between" style={{ justifyContent: 'space-between' }}>
                          <span className="flex" style={{ gap: 8 }}>
                            <input type="checkbox" className="check" checked={selectedIds.includes(id)}
                              onChange={(e) => toggleHead(h.id, e.target.checked)} />
                            <span>{h.label}</span>
                          </span>
                          <span className="flex" style={{ gap: 4 }}>
                            {hasWbs && <span className="pill blue">Has WBS</span>}
                            {modalHasBtMapping && <span className="pill green">In {modalBtName}</span>}
                          </span>
                        </label>
                      );
                    })}
                    {filtered.length === 0 && <div className="empty">No matching budget heads</div>}
                  </div>
                  {conflictingSelected.length > 0 && (
                    <div style={{ marginTop: 8, padding: 8, border: '1px solid var(--amber)', borderRadius: 8 }}>
                      <div className="hint" style={{ color: 'var(--amber)', marginBottom: 4 }}>
                        Conflicting heads outside <b>{modalBtName}</b> — uncheck to remove before saving:
                      </div>
                      {conflictingSelected.map((h) => (
                        <label key={h.id} className="member-select-option flex-between" style={{ justifyContent: 'space-between' }}>
                          <span className="flex" style={{ gap: 8 }}>
                            <input type="checkbox" className="check" checked
                              onChange={(e) => toggleHead(h.id, e.target.checked)} />
                            <span>{h.label}</span>
                          </span>
                          <span className="pill red">Outside {modalBtName}</span>
                        </label>
                      ))}
                    </div>
                  )}
                  {removedWithWbs.length > 0 && (
                    <div className="hint" style={{ color: 'var(--red)', marginTop: 4 }}>
                      Warning: existing WBS code{removedWithWbs.length === 1 ? '' : 's'} <b>{removedWithWbs.map((c) => `${c.code} (${c.head || headLabelById(c.budget_head_id)})`).join(', ')}</b> will no longer match {towerName}&apos;s assigned heads.
                    </div>
                  )}
                  {assignModal.error && <div className="field-error" role="alert">{assignModal.error}</div>}
                </div>
              </div>
            );
          })()}
        </Modal>
      )}

      {towers && !towerId && (
        <div className="card"><div className="empty">WBS codes belong to a tower. Add one under <Link href="/projects">Projects &amp; Towers</Link> first.</div></div>
      )}

      {towerId && (
        <div className="card">
          {unlisted > 0 && (
            <div className="card-pad flex-between" style={{ flexWrap: 'wrap', borderBottom: '1px solid var(--border)' }}>
              <span>{unlisted} {unlisted === 1 ? 'code' : 'codes'} already used in {towerName}’s budget and orders {unlisted === 1 ? 'is' : 'are'} missing from this list.</span>
              <button className="btn sm" disabled={busy} onClick={addUsed}>Add {unlisted === 1 ? 'it' : 'them'}</button>
            </div>
          )}
          <div className="table-wrap">
            <table className="tbl responsive-tbl wbs-tbl">
              <thead>
                <tr>
                  <th>WBS code</th>
                  <th>Budget head</th>
                  <th className="col-extra">Description</th>
                  <th className="col-extra">Used in</th>
                  <th className="col-extra" style={{ width: 120 }}>
                    {parents.length > 0 && <button type="button" className="btn xs" onClick={() => setClosed(anyClosed ? [] : parents)}>{anyClosed ? 'Expand all' : 'Collapse all'}</button>}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const editing = row.id === 'new' || draft?.row?.id === row.id;
                  const open = editing || rowExp.isOpen(row.id);
                  const inUse = row.used_in.length > 0;
                  const lockedTitle = `In use (${row.used_in.join(', ')})`;
                  const isTop = row.id !== 'new' && row.depth === 0;
                  const isDupHead = isTop && row.budget_head_id && duplicateHeadIdSet.has(Number(row.budget_head_id));
                  const isUnassignedHead = isTop && row.budget_head_id && !allowedHeadIds.includes(Number(row.budget_head_id));
                  const isOutsideBt = isTop && hasBtMapping && row.budget_head_id && !btMappedHeadIds.includes(Number(row.budget_head_id));
                  const parentRow = row.parent_id ? rowById[row.parent_id] : null;
                  const descEl = editing ? (
                    <input ref={draft.parent ? textRef : undefined} autoFocus={!!draft.parent} className="input sm" aria-label="Description"
                      placeholder={draft.parent ? 'Description of this sub-code *' : 'Description (optional)'} value={draft.text}
                      onChange={(e) => setDraft({ ...draft, text: e.target.value })} onKeyDown={onDraftKey} />
                  ) : (
                    <span className={row.description ? '' : 'muted'}>{row.description || '—'}</span>
                  );
                  const usedEl = row.used_in.length > 0
                    ? <div className="flex" style={{ gap: 5, flexWrap: 'wrap' }}>{row.used_in.map((source) => <span key={source} className="pill gray">{source}</span>)}</div>
                    : <span className="muted">—</span>;
                  const actionsEl = (
                    <div className="flex" style={{ gap: 5, flexWrap: 'wrap' }}>
                      {editing ? (
                        <>
                          <button type="button" className="btn xs primary icon-action" disabled={busy || !draftReady} aria-label="Save" title="Save" onClick={saveDraft}><IcCheck /></button>
                          <button type="button" className="btn xs icon-action" aria-label="Cancel" title="Cancel" onClick={() => setDraft(null)}><IcX /></button>
                        </>
                      ) : (
                        <>
                          <button type="button" className="btn xs icon-action" aria-label={`Add sub-code under ${row.code}`} title="Add sub-code" onClick={() => startAdd(row)}><IcPlus /></button>
                          <button type="button" className="btn xs icon-action" aria-label={`Edit ${row.code}`} title="Edit" onClick={() => startEdit(row)}><IcEdit /></button>
                          <button type="button" className="btn xs danger icon-action" disabled={busy || inUse} aria-label={`Delete ${row.code}`} title={inUse ? lockedTitle : 'Delete'} onClick={() => del(row)}><IcTrash /></button>
                        </>
                      )}
                    </div>
                  );
                  return (
                    <Fragment key={row.id}>
                      <tr className={open ? 'row-expanded' : undefined}>
                        <td>
                          <div className="row-primary-cell" style={{ paddingLeft: row.depth ? Math.min(row.depth * 14, 28) : 0 }}>
                            {!editing && <RowToggle open={open} onClick={() => rowExp.toggle(row.id)} label={row.code} />}
                            {parents.includes(row.id) ? (
                              <button type="button" className="btn xs ghost icon-action" aria-expanded={!closed.includes(row.id)} aria-label={`Codes below ${row.code}`} onClick={() => toggle(row.id)}>
                                <IcChevron style={{ transform: closed.includes(row.id) ? 'none' : 'rotate(90deg)' }} />
                              </button>
                            ) : null}
                            {editing ? (
                              <div className="flex" style={{ gap: 4, flex: 1, minWidth: 0 }}>
                                {draft.parent && <span className="mono muted" style={{ whiteSpace: 'nowrap' }}>{draft.parent.code}.</span>}
                                <input className="input sm mono" style={{ width: draft.parent ? 64 : '100%', maxWidth: 190 }} aria-label="WBS code" value={draftCode} disabled={inUse} title={inUse ? lockedTitle : undefined}
                                  onChange={(e) => setDraft({ ...draft, code: e.target.value })} onKeyDown={onDraftKey} />
                              </div>
                            ) : <span className={`mono row-primary-link${row.depth ? '' : ' strong'}`}>{row.code}</span>}
                          </div>
                        </td>
                        <td className={row.depth ? 'muted' : 'strong'}>
                          {editing ? (
                            draft.parent ? (
                              <span className="muted" style={{ fontSize: 12.5 }}>Under {draft.parent.code}</span>
                            ) : (
                              <SearchableSelect className="input sm" aria-label="Budget head" value={draft.head}
                                onChange={(e) => setDraft({ ...draft, head: e.target.value })}>
                                <option value="">Choose a head…</option>
                                {(assignedHeads.some((h) => Number(h.id) === Number(row.budget_head_id)) ? assignedHeads : [...assignedHeads, { id: row.budget_head_id, label: row.head }]).map((h) => {
                                  const usedByOther = (codesByHead[Number(h.id)] || []).find((c) => c.id !== row.id);
                                  return (
                                    <option key={h.id} value={h.id} disabled={!!usedByOther}>
                                      {usedByOther ? `${h.label} (used by ${usedByOther.code})` : h.label}
                                    </option>
                                  );
                                })}
                              </SearchableSelect>
                            )
                          ) : (
                            row.depth === 0 ? (
                              <div className="flex" style={{ gap: 6, flexWrap: 'wrap' }}>
                                <span>{row.head || headLabelById(row.budget_head_id)}</span>
                                {isDupHead && <span className="pill red" title="Another top-level WBS code already uses this budget head">Duplicate head</span>}
                                {isUnassignedHead && <span className="pill red" title="This budget head is not assigned to this tower">Not assigned</span>}
                                {isOutsideBt && <span className="pill amber" title={`Not mapped to ${towerBtName}`}>Not in {towerBtName}</span>}
                              </div>
                            ) : (
                              <span style={{ fontSize: 12.5 }}>{parentRow ? `↳ ${parentRow.code}` : '—'}</span>
                            )
                          )}
                        </td>
                        <td className="col-extra" style={{ minWidth: 200 }}>{descEl}</td>
                        <td className="col-extra">{usedEl}</td>
                        <td className="col-extra">{actionsEl}</td>
                      </tr>
                      {open && (
                        <tr className="row-detail">
                          <td colSpan={5}>
                            <div className="row-detail-grid">
                              <div className="row-detail-item span-2"><span>Description</span>{descEl}</div>
                              <div className="row-detail-item"><span>Used in</span>{usedEl}</div>
                              <div className="row-detail-item"><span>Actions</span>{actionsEl}</div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
                {list && rows.length === 0 && <tr><td colSpan={5}><div className="empty">No WBS codes for {towerName} yet. Choose a head and a code above to add the first one.</div></td></tr>}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </>
  );
}
