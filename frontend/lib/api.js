'use client';

import { beginDataLoad, endDataLoad } from '@/lib/loading';

const TOKEN_KEY = 'buildbill_token';
const GET_CACHE_TTL_MS = 30000;
const inflightGets = new Map();
const getCache = new Map();

function notifySessionExpired() {
  if (typeof window === 'undefined') return;
  clearApiCache();
  localStorage.removeItem(TOKEN_KEY);
  window.dispatchEvent(new Event('buildbill:session-expired'));
}

export function clearApiCache() {
  getCache.clear();
  inflightGets.clear();
}

export function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(t) {
  if (typeof window === 'undefined') return;
  clearApiCache();
  if (t) localStorage.setItem(TOKEN_KEY, t);
  else localStorage.removeItem(TOKEN_KEY);
  window.dispatchEvent(new Event('buildbill:auth-change'));
}

export async function api(path, { method = 'GET', body, formData, silent = false, fresh = false } = {}) {
  const upperMethod = method.toUpperCase();
  const isGet = upperMethod === 'GET';
  const trackLoad = !silent;
  const cacheableGet = isGet && !formData && !path.startsWith('/me');

  // Serve recent identical GET responses immediately (cleared on any write or token change).
  if (cacheableGet && !fresh) {
    const hit = getCache.get(path);
    if (hit && Date.now() - hit.ts < GET_CACHE_TTL_MS) {
      return hit.data;
    }
  }

  // Deduplicate concurrent identical GET requests (e.g. Strict Mode / dual widgets)
  if (isGet && !formData && inflightGets.has(path)) {
    return inflightGets.get(path);
  }

  const run = async () => {
    if (trackLoad) beginDataLoad();
    try {
      const token = getToken();
      const headers = { Accept: 'application/json' };
      if (token) headers.Authorization = `Bearer ${token}`;
      let payload;
      if (formData) {
        payload = formData; // let browser set multipart boundary
      } else if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
        payload = JSON.stringify(body);
      }
      const res = await fetch(`/api${path}`, { method: upperMethod, headers, body: payload, cache: 'no-store' });
      let data = null;
      try { data = await res.json(); } catch { /* no body */ }
      if (!res.ok) {
        const err = new Error(data?.message || `Request failed (${res.status})`);
        err.status = res.status;
        err.errors = data?.errors || null;
        // "The <x> module is switched off." or Laravel's route-not-found 404 for a disabled module
        const msg = String(data?.message || '');
        err.moduleOff = res.status === 404 && (/module is switched off\.?$/i.test(msg) || /route api\/.* could not be found/i.test(msg));
        if (res.status === 401 && typeof window !== 'undefined' && path !== '/login') {
          notifySessionExpired();
        }
        throw err;
      }
      if (cacheableGet) {
        getCache.set(path, { data, ts: Date.now() });
      } else if (!isGet) {
        getCache.clear();
      }
      return data;
    } finally {
      if (trackLoad) endDataLoad();
    }
  };

  if (isGet && !formData) {
    const promise = run().finally(() => inflightGets.delete(path));
    inflightGets.set(path, promise);
    return promise;
  }

  return run();
}

export const apiGet = (p, opts) => api(p, opts);
export const apiPost = (p, body, opts) => api(p, { method: 'POST', body, ...opts });
export const apiPostForm = (p, formData, opts) => api(p, { method: 'POST', formData, ...opts });
export const apiPut = (p, body, opts) => api(p, { method: 'PUT', body, ...opts });
export const apiPatch = (p, body, opts) => api(p, { method: 'PATCH', body, ...opts });
export const apiDelete = (p, opts) => api(p, { method: 'DELETE', ...opts });

export async function apiDownload(path, fileName) {
  beginDataLoad();
  try {
    const token = getToken();
    const headers = { Accept: 'application/octet-stream' };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res = await fetch(`/api${path}`, { headers, cache: 'no-store' });

    if (!res.ok) {
      let data = null;
      try { data = await res.json(); } catch { /* response may not be JSON */ }
      if (res.status === 401) notifySessionExpired();
      const error = new Error(data?.message || `Request failed (${res.status})`);
      error.status = res.status;
      error.errors = data?.errors || null;
      throw error;
    }

    const url = URL.createObjectURL(await res.blob());
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  } finally {
    endDataLoad();
  }
}
