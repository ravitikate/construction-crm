'use client';

import { Suspense, useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import AppShell from '@/components/AppShell';
import AddableSelect from '@/components/AddableSelect';
import MasterList from '@/components/MasterList';
import SearchableSelect from '@/components/SearchableSelect';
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

  if (!buildingTypes.length) {
    return (
      <div className="card"><div className="empty">No building types yet. Add them in <Link href="/settings/masters">Settings → Masters → Building Types</Link>.</div></div>
    );
  }

  return (
    <div className="card card-pad">
      <div className="flex-between mb14" style={{ flexWrap: 'wrap', gap: 12 }}>
        <div className="field" style={{ minWidth: 260, flex: '0 1 320px' }}>
          <label>Building type</label>
          <SearchableSelect className="input" aria-label="Building type" value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
            {buildingTypes.map((bt) => <option key={bt.id} value={bt.id}>{bt.label}</option>)}
          </SearchableSelect>
        </div>
        <button type="button" className="btn primary" disabled={busy || !selectedId} onClick={save}>
          {busy ? <span className="spinner" /> : 'Save mapping'}
        </button>
      </div>
      <div className="card-sub" style={{ marginBottom: 12 }}>
        Select the budget heads that should be pre-checked when creating a new project of this building type.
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
    </div>
  );
}

function WbsCodes({ place: { projectId, towerId }, setPlace }) {
  const toast = useToast();
  const opts = useOptions();
  const heads = opts.budget_head || [];
  const tdsRates = opts.tds_rate || [];
  const [projects, setProjects] = useState([]);
  const [towers, setTowers] = useState(null); // null until loaded
  const [list, setList] = useState(null); // null until loaded
  const [closed, setClosed] = useState([]); // ids of rows whose sub-codes are hidden
  const [top, setTop] = useState({ head: '', code: null }); // new top-level code; null = the suggested one
  const [draft, setDraft] = useState(null); // sub-code being added, or row being edited: { row?, parent?, code, text, head }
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

  useEffect(() => { shownTower.current = towerId; setList(null); setTop({ head: '', code: null }); setDraft(null); load(); }, [towerId, load]);

  /** Saves one change and reloads the list; resolves to whether it worked. */
  const save = async (request, message) => {
    if (busy) return false;
    setBusy(true);
    try { await request(); toast(message); await load(); return true; } catch (e) { toast(errMsg(e), 'err'); return false; } finally { setBusy(false); }
  };

  const topCode = top.code ?? nextCode(codes.filter((c) => c.depth === 0));
  const addTop = async () => {
    const done = await save(() => apiPost('/settings/wbs', { subproject_id: towerId, code: topCode, budget_head_id: top.head }), `${topCode} added`);
    if (done) setTop({ head: '', code: null });
  };

  const addUsed = async () => {
    if (await save(() => apiPost('/settings/wbs/add-used', { subproject_id: towerId }), 'Added')) loadOptions(true);
  };

  const startAdd = (parent) => { setClosed(closed.filter((id) => id !== parent.id)); setDraft({ parent, code: null, text: '', tds_percent: '' }); };
  const startEdit = (row) => {
    const parent = codes.find((c) => c.id === row.parent_id);
    setDraft({ row, parent, code: tailOf(row.code, parent), text: row.description || row.head || '', head: row.budget_head_id, tds_percent: row.tds_percent ?? '' });
  };

  const draftCode = draft && (draft.code ?? tailOf(nextCode(codes.filter((c) => c.parent_id === draft.parent.id), `${draft.parent.code}.1`), draft.parent));
  const draftReady = draft && draftCode.trim() && (draft.parent ? draft.text.trim() : draft.head);
  const saveDraft = async () => {
    if (!draftReady) return;
    const { row, parent, text, head, tds_percent } = draft;
    const code = parent ? `${parent.code}.${draftCode.trim()}` : draftCode;
    const tds = tds_percent !== '' && tds_percent !== null && tds_percent !== undefined ? Number(tds_percent) : null;
    const body = parent ? { code, description: text, tds_percent: tds } : { code, budget_head_id: head, tds_percent: tds };
    const done = await save(
      () => (row ? apiPut(`/settings/wbs/${row.id}`, body) : apiPost('/settings/wbs', { subproject_id: towerId, ...body })),
      row ? 'Saved' : `${code} added`,
    );
    if (!done) return;
    setDraft(row ? null : { parent, code: null, text: '', tds_percent: '' }); // stay open for the next sub-code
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

  const towerName = towers?.find((t) => String(t.id) === String(towerId))?.name;

  return (
    <>
      <div className="card card-pad" style={{ marginBottom: 14 }}>
        <div className="flex" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'flex-end' }}>
          <div className="field" style={{ flex: '1 1 180px' }}><label>Project</label>
            <SearchableSelect className="input" aria-label="Project" value={projectId} onChange={(e) => setPlace({ projectId: e.target.value, towerId: '' })}>
              {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </SearchableSelect>
          </div>
          <div className="field" style={{ flex: '1 1 140px' }}><label>Tower</label>
            <SearchableSelect className="input" aria-label="Tower" value={towerId} onChange={(e) => setPlace({ projectId, towerId: e.target.value })}>
              {(towers || []).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </SearchableSelect>
          </div>
          {towerId && (
            <>
              <div className="field" style={{ flex: '2 1 240px' }}><label>Budget head</label>
                <AddableSelect value={top.head} options={heads} addType="budget_head" addTitle="Add budget head" placeholder="Choose a head…"
                  onChange={(head) => setTop({ ...top, head })} />
              </div>
              <div className="field" style={{ flex: '1 1 170px' }}><label htmlFor="wbs-code">WBS code</label>
                <input id="wbs-code" className="input" placeholder="PL0001-Bldg-1" value={topCode}
                  onChange={(e) => setTop({ ...top, code: e.target.value })} onKeyDown={(e) => e.key === 'Enter' && top.head && topCode.trim() && addTop()} />
              </div>
              <button className="btn primary" disabled={busy || !top.head || !topCode.trim()} onClick={addTop}>{busy && top.head ? <span className="spinner" /> : '+ Add'}</button>
            </>
          )}
        </div>
      </div>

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
            <table className="tbl">
              <thead>
                <tr>
                  <th>WBS code</th><th>Head / description</th><th style={{ width: 92 }}>TDS %</th><th>Used in</th>
                  <th style={{ width: 120 }}>
                    {parents.length > 0 && <button type="button" className="btn xs" onClick={() => setClosed(anyClosed ? [] : parents)}>{anyClosed ? 'Expand all' : 'Collapse all'}</button>}
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const editing = row.id === 'new' || draft?.row?.id === row.id;
                  const inUse = row.used_in.length > 0;
                  const lockedTitle = `In use (${row.used_in.join(', ')})`;
                  return (
                    <tr key={row.id}>
                      <td>
                        <div className="flex" style={{ gap: 4, paddingLeft: row.depth * INDENT }}>
                          {parents.includes(row.id) ? (
                            <button type="button" className="btn xs ghost icon-action" aria-expanded={!closed.includes(row.id)} aria-label={`Codes below ${row.code}`} onClick={() => toggle(row.id)}>
                              <IcChevron style={{ transform: closed.includes(row.id) ? 'none' : 'rotate(90deg)' }} />
                            </button>
                          ) : <span style={{ flex: '0 0 28px' }} />}
                          {editing ? (
                            <>
                              {draft.parent && <span className="mono muted" style={{ whiteSpace: 'nowrap' }}>{draft.parent.code}.</span>}
                              <input className="input sm mono" style={{ width: draft.parent ? 64 : 190 }} aria-label="WBS code" value={draftCode} disabled={inUse} title={inUse ? lockedTitle : undefined}
                                onChange={(e) => setDraft({ ...draft, code: e.target.value })} onKeyDown={onDraftKey} />
                            </>
                          ) : <span className={`mono${row.depth ? '' : ' strong'}`} style={{ whiteSpace: 'nowrap' }}>{row.code}</span>}
                        </div>
                      </td>
                      <td className={row.depth ? '' : 'strong'} style={{ minWidth: 220 }}>
                        {!editing ? (row.description || row.head)
                          : draft.parent ? (
                            <input ref={textRef} autoFocus className="input sm" aria-label="Description" placeholder="Description of this sub-code" value={draft.text}
                              onChange={(e) => setDraft({ ...draft, text: e.target.value })} onKeyDown={onDraftKey} />
                          ) : (
                            <AddableSelect size="sm" allowAdd={false} value={draft.head} placeholder="Choose a head…"
                              options={heads.some((h) => h.id === row.budget_head_id) ? heads : [...heads, { id: row.budget_head_id, label: row.head }]}
                              onChange={(head) => setDraft({ ...draft, head })} />
                          )}
                      </td>
                      <td>
                        {editing ? (
                          <select className="input sm" aria-label="TDS %" value={draft.tds_percent ?? ''} onChange={(e) => setDraft({ ...draft, tds_percent: e.target.value })}>
                            <option value="">—</option>
                            {tdsRates.map((r) => <option key={r.id} value={r.value}>{Number(r.value)}%</option>)}
                          </select>
                        ) : (
                          <span className="muted mono">{row.tds_percent !== null && row.tds_percent !== undefined ? `${Number(row.tds_percent)}%` : '—'}</span>
                        )}
                      </td>
                      <td><div className="flex" style={{ gap: 5 }}>{row.used_in.map((source) => <span key={source} className="pill gray">{source}</span>)}</div></td>
                      <td>
                        <div className="flex" style={{ gap: 5 }}>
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
                      </td>
                    </tr>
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
