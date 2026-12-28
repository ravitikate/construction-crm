'use client';

import { Fragment, useCallback, useEffect, useState } from 'react';
import { apiGet, apiPost, apiPut, apiDelete } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { loadOptions } from '@/lib/options';
import { confirmAction } from '@/lib/sweet-alert';
import { IcCheck, IcEdit, IcTrash, IcX } from '@/components/Icons';
import { usePagedTable, useExpandableRows, TableToolbar, TablePager } from '@/components/DataTableControls';

const EMPTY = { label: '', value: '', meta: '' };

/**
 * One Settings dropdown list: add, change, hide and delete its values.
 *
 * Props:
 *   type          master type in /settings/options, e.g. 'unit'
 *   label         heading (leave out when a tab already names the list)
 *   hint          where the list is used
 *   one           a single value in words, e.g. 'unit'
 *   kind          'text' (default) | 'percent' (a rate, shown as "18%") | 'meta' (a name plus the key that is stored)
 */
export default function MasterList({ type, label, hint, one, kind = 'text' }) {
  const toast = useToast();
  const [items, setItems] = useState(null); // null until loaded
  const [draft, setDraft] = useState(EMPTY); // value being added
  const [edit, setEdit] = useState(null); // value being changed, with its id
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try { setItems(await apiGet(`/settings/options/${type}`)); } catch (e) { toast(errMsg(e), 'err'); }
  }, [type, toast]);

  useEffect(() => { load(); }, [load]);

  const searchFn = useCallback((it) => `${it.label || ''} ${it.value ?? ''} ${it.meta || ''}`, []);
  const tbl = usePagedTable(items || [], searchFn, { defaultPageSize: 10 });
  const exp = useExpandableRows();

  /** Runs one change, then refreshes this list and every dropdown that uses it; resolves to whether it worked. */
  const save = async (change) => {
    setBusy(true);
    try { toast(await change()); await load(); loadOptions(true); return true; } catch (e) { toast(errMsg(e), 'err'); return false; } finally { setBusy(false); }
  };

  const ready = (v) => (kind === 'percent' ? v.value !== '' && Number(v.value) >= 0 && Number(v.value) <= 100 : !!v.label.trim());
  const bodyOf = (v) => {
    if (kind === 'percent') return { label: `${Number(v.value)}%`, value: Number(v.value) };
    if (kind === 'meta') return { label: v.label, meta: v.meta.trim() || v.label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_') };
    return { label: v.label };
  };

  const add = async (e) => {
    e.preventDefault();
    const done = await save(async () => {
      const option = await apiPost('/settings/options', { type, ...bodyOf(draft) });
      if (items?.some((it) => it.id === option.id)) throw new Error(`${option.label} is already in this list.`);
      return `${option.label} added`;
    });
    if (done) setDraft(EMPTY);
  };

  const saveEdit = async () => {
    if (!busy && ready(edit) && await save(async () => { await apiPut(`/settings/options/${edit.id}`, bodyOf(edit)); return 'Saved'; })) setEdit(null);
  };

  const toggle = (it) => save(async () => {
    await apiPut(`/settings/options/${it.id}`, { label: it.label, value: it.value, is_active: !it.is_active });
    return `${it.label} ${it.is_active ? 'hidden from' : 'shown in'} dropdowns`;
  });

  const del = async (it) => {
    if (!(await confirmAction(`Delete "${it.label}"?`, { confirmText: 'Delete', danger: true }))) return;
    save(async () => { await apiDelete(`/settings/options/${it.id}`); return 'Deleted'; });
  };

  const nameInput = (v, onChange, props) => (kind === 'percent'
    ? <input type="number" min="0" max="100" step="0.01" value={v.value} onChange={(e) => onChange({ ...v, value: e.target.value })} {...props} />
    : <input value={v.label} onChange={(e) => onChange({ ...v, label: e.target.value })} {...props} />);
  const keyInput = (v, onChange, props) => <input aria-label="Stored key" value={v.meta} onChange={(e) => onChange({ ...v, meta: e.target.value })} {...props} />;
  const onEditKey = (e) => { if (e.key === 'Enter') saveEdit(); if (e.key === 'Escape') setEdit(null); };

  return (
    <div className="card master-list">
      <form className="card-pad" onSubmit={add}>
        {label && <h2 className="card-title">{label}</h2>}
        <div className="card-sub">{hint}</div>
        <div className="flex" style={{ gap: 8, flexWrap: 'wrap' }}>
          {nameInput(draft, setDraft, {
            className: 'input', 'aria-label': `New ${one}`, placeholder: kind === 'percent' ? 'Rate in %, e.g. 18' : `New ${one}…`,
            style: kind === 'percent' ? { width: 180 } : { flex: '1 1 200px', width: 'auto' },
          })}
          {kind === 'meta' && keyInput(draft, setDraft, { className: 'input', style: { width: 240 }, placeholder: 'Key stored, e.g. contractor (optional)' })}
          <button className="btn primary" disabled={busy || !ready(draft)}>{busy && ready(draft) ? <span className="spinner" /> : '+ Add'}</button>
        </div>
      </form>

      <TableToolbar table={tbl} placeholder={`Search ${one}…`} />

      <div className="table-wrap" style={{ borderTop: '1px solid var(--border)' }}>
        <table className="tbl responsive-tbl master-tbl">
          <thead>
            <tr>
              <th>Name</th>
              {kind === 'meta' && <th className="col-extra">Stored key</th>}
              <th style={{ width: 120 }}>Active</th>
              <th style={{ width: 88 }} />
            </tr>
          </thead>
          <tbody>
            {tbl.rows.map((it) => {
              const editing = edit?.id === it.id;
              const open = exp.isOpen(it.id);
              const colSpan = kind === 'meta' ? 4 : 3;
              return (
                <Fragment key={it.id}>
                  <tr className={open ? 'row-expanded' : undefined}>
                    <td className={it.is_active ? 'strong' : 'muted'}>
                      <div className="row-primary-cell">
                        {kind === 'meta' && (
                          <button
                            type="button"
                            className={`row-toggle-btn${open ? ' open' : ''}`}
                            onClick={() => exp.toggle(it.id)}
                            aria-expanded={open}
                            aria-label={open ? `Collapse ${it.label}` : `Expand ${it.label}`}
                          >
                            {open ? '−' : '+'}
                          </button>
                        )}
                        <span className="row-primary-link" style={{ flex: 1 }}>
                          {editing ? nameInput(edit, setEdit, { className: 'input sm', 'aria-label': `Change ${it.label}`, autoFocus: true, onKeyDown: onEditKey, style: kind === 'percent' ? { width: '100%', maxWidth: 120 } : { width: '100%' } })
                            : kind === 'percent' ? `${Number(it.value)}%` : it.label}
                        </span>
                      </div>
                    </td>
                    {kind === 'meta' && (
                      <td className="mono muted col-extra">{editing ? keyInput(edit, setEdit, { className: 'input sm', onKeyDown: onEditKey }) : it.meta || '—'}</td>
                    )}
                    <td>
                      <button type="button" role="switch" aria-checked={it.is_active} aria-label={`Show ${it.label} in dropdowns`} title={it.is_active ? 'Hide from dropdowns' : 'Show in dropdowns'}
                        className={`switch sm ${it.is_active ? 'on' : ''}`} style={{ display: 'block' }} disabled={busy} onClick={() => toggle(it)}><span className="knob" /></button>
                    </td>
                    <td style={{ whiteSpace: 'nowrap' }}>
                      <div className="flex" style={{ gap: 4, justifyContent: 'flex-end', flexWrap: 'nowrap' }}>
                        {editing ? (
                          <>
                            <button type="button" className="btn xs primary icon-action" disabled={busy || !ready(edit)} aria-label="Save" title="Save" onClick={saveEdit}><IcCheck /></button>
                            <button type="button" className="btn xs icon-action" aria-label="Cancel" title="Cancel" onClick={() => setEdit(null)}><IcX /></button>
                          </>
                        ) : (
                          <>
                            <button type="button" className="btn xs icon-action" aria-label={`Edit ${it.label}`} title="Edit" onClick={() => setEdit({ id: it.id, label: it.label, value: it.value ?? '', meta: it.meta || '' })}><IcEdit /></button>
                            <button type="button" className="btn xs danger icon-action" disabled={busy} aria-label={`Delete ${it.label}`} title="Delete" onClick={() => del(it)}><IcTrash /></button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                  {kind === 'meta' && open && (
                    <tr className="row-detail">
                      <td colSpan={colSpan}>
                        <div className="row-detail-grid">
                          <div className="row-detail-item span-2">
                            <span>Stored key</span>
                            {editing
                              ? keyInput(edit, setEdit, { className: 'input sm', onKeyDown: onEditKey })
                              : <b className="mono">{it.meta || '—'}</b>}
                          </div>
                        </div>
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {items && tbl.filteredCount === 0 && (
              <tr>
                <td colSpan={kind === 'meta' ? 4 : 3}>
                  <div className="empty">
                    {tbl.isFiltered ? `No matching ${one} found.` : `Nothing here yet. Add the first ${one} above.`}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <TablePager table={tbl} />
    </div>
  );
}
