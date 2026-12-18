'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { useState } from 'react';
import { addOption } from '@/lib/options';
import { IcCheck, IcPlus, IcX } from '@/components/Icons';

/**
 * Select backed by Settings masters, with an inline "+ add" popover when the
 * option is missing. Used for Location, Client, Vendor, Unit, GST %, Retention %.
 *
 * Props:
 *   value, onChange(value)      — selected value (string | number | '')
 *   options                     — [{ id, label, value, type }]
 *   valueKey / labelKey         — which fields to use (default id / label)
 *   addType                     — master type posted to /settings/options (omitted for custom onAdd)
 *   addKind                     — 'text' (default) | 'percent' (numeric %, label shown as "18%")
 *   onAdd({label, value})       — custom create handler; resolves to the created option object
 *   allowAdd                    — show the + button (default true)
 *   placeholder, size ('sm'|''), style, disabled
 */
export default function AddableSelect({
  value, onChange, options = [], valueKey = 'id', labelKey = 'label',
  addType, addKind = 'text', onAdd, allowAdd = true, placeholder = '— Select —',
  size = '', style, disabled, addTitle = 'Add new',
}) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [pct, setPct] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const canAdd = allowAdd && (onAdd || addType);
  const cls = `input${size === 'sm' ? ' sm' : ''}`;

  const commit = async () => {
    setErr('');
    let label = '';
    let val = null;
    if (addKind === 'percent') {
      const n = Number(pct);
      if (!pct || Number.isNaN(n) || n < 0 || n > 100) { setErr('Enter a % between 0 and 100'); return; }
      val = n;
      label = `${Number(n.toFixed(2))}%`;
    } else {
      label = text.trim();
      if (!label) { setErr('Enter a name'); return; }
    }
    setBusy(true);
    try {
      const created = onAdd ? await onAdd({ label, value: val }) : await addOption(addType, { label, value: val });
      setOpen(false); setText(''); setPct('');
      if (created && created[valueKey] !== undefined) onChange(created[valueKey]);
      else if (val !== null) onChange(val);
    } catch (e) {
      setErr(e?.errors ? Object.values(e.errors).flat()[0] : (e.message || 'Could not add'));
    } finally { setBusy(false); }
  };

  const has = options.some((o) => String(o[valueKey]) === String(value));

  return (
    <div className="asel" style={style}>
      <SearchableSelect className={cls} value={value ?? ''} disabled={disabled || busy}
        onChange={(e) => onChange(e.target.value)}>
        <option value="">{placeholder}</option>
        {!has && value !== '' && value !== undefined && value !== null && (
          <option value={value}>{value}</option>
        )}
        {options.map((o) => (
          <option key={o.id ?? `${o[valueKey]}`} value={o[valueKey]}>{o[labelKey]}</option>
        ))}
      </SearchableSelect>
      {canAdd && !disabled && (
        <button type="button" className="asel-btn" aria-label={addTitle} title={addTitle} onClick={() => { setOpen((v) => !v); setErr(''); }}><IcPlus /></button>
      )}
      {open && (
        <>
          <div className="asel-backdrop" onClick={() => setOpen(false)} />
          <div className="asel-pop">
            <div className="hint" style={{ fontWeight: 700 }}>{addTitle}</div>
            {addKind === 'percent' ? (
              <div className="flex" style={{ gap: 6 }}>
                <input autoFocus className="input sm" type="number" min="0" max="100" step="0.01" placeholder="e.g. 18"
                  value={pct} onChange={(e) => setPct(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && commit()} />
                <span className="muted">%</span>
              </div>
            ) : (
              <input autoFocus className="input sm" placeholder="Type new name…" value={text}
                onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && commit()} />
            )}
            {err && <div style={{ color: 'var(--red)', fontSize: 11.5 }}>{err}</div>}
            <div className="flex" style={{ justifyContent: 'flex-end', gap: 6 }}>
              <button type="button" className="btn xs icon-action" aria-label="Cancel" title="Cancel" onClick={() => setOpen(false)}><IcX /></button>
              <button type="button" className="btn xs primary icon-action" aria-label="Add and select" title="Add and select" disabled={busy} onClick={commit}>{busy ? <span className="spinner" /> : <IcCheck />}</button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
