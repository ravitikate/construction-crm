'use client';

import { useEffect, useState } from 'react';
import { apiGet, apiPost } from '@/lib/api';
import { setActiveTimezone } from '@/lib/format';

/**
 * Settings-managed dropdown masters (location / unit / gst_rate / retention_rate).
 * Loaded once and shared across every page; addOption() refreshes all subscribers.
 */

let cache = null;
let inflight = null;
const listeners = new Set();

function emit() { listeners.forEach((l) => l(cache)); }

if (typeof window !== 'undefined') {
  window.addEventListener('buildbill:auth-change', () => {
    cache = null;
    inflight = null;
    emit();
  });
}

export async function loadOptions(force = false) {
  if (cache && !force) return cache;
  if (inflight && !force) return inflight;
  inflight = (async () => {
    try {
      cache = await apiGet('/settings/options', { silent: true, fresh: force });
      const activeTz = cache?.timezone?.[0]?.meta || cache?.timezone?.[0]?.label;
      if (activeTz) setActiveTimezone(activeTz);
      emit();
    } catch { /* settings module unavailable → dropdowns fall back to plain inputs */ }
    finally { inflight = null; }
    return cache;
  })();
  return inflight;
}

export function useOptions() {
  const [opts, setOpts] = useState(cache);
  useEffect(() => {
    const l = (v) => setOpts(v);
    listeners.add(l);
    if (!cache) loadOptions();
    return () => listeners.delete(l);
  }, []);
  return opts || { location: [], unit: [], gst_rate: [], retention_rate: [] };
}

export async function addOption(type, payload) {
  const created = await apiPost('/settings/options', { type, ...payload });
  await loadOptions(true);
  return created;
}
