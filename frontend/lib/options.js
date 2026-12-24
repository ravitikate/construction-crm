'use client';

import { useEffect, useState } from 'react';
import { apiGet, apiPost } from '@/lib/api';

/**
 * Settings-managed dropdown masters (location / unit / gst_rate / retention_rate).
 * Loaded once and shared across every page; addOption() refreshes all subscribers.
 */

let cache = null;
const listeners = new Set();

function emit() { listeners.forEach((l) => l(cache)); }

export async function loadOptions(force = false) {
  if (cache && !force) return cache;
  try {
    cache = await apiGet('/settings/options');
    emit();
  } catch { /* settings module unavailable → dropdowns fall back to plain inputs */ }
  return cache;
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
