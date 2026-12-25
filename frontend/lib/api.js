'use client';

import { beginDataLoad, endDataLoad } from '@/lib/loading';

const TOKEN_KEY = 'buildbill_token';

export function getToken() {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem(TOKEN_KEY);
}
export function setToken(t) {
  if (typeof window === 'undefined') return;
  if (t) localStorage.setItem(TOKEN_KEY, t);
  else localStorage.removeItem(TOKEN_KEY);
}

export async function api(path, { method = 'GET', body, formData, silent = false } = {}) {
  const isDataLoad = method.toUpperCase() === 'GET' && !silent;
  if (isDataLoad) beginDataLoad();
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
    const res = await fetch(`/api${path}`, { method, headers, body: payload, cache: 'no-store' });
    let data = null;
    try { data = await res.json(); } catch { /* no body */ }
    if (!res.ok) {
      const err = new Error(data?.message || `Request failed (${res.status})`);
      err.status = res.status;
      err.errors = data?.errors || null;
      // "The <x> module is switched off." or Laravel's route-not-found 404 for a disabled module
      const msg = String(data?.message || '');
      err.moduleOff = res.status === 404 && (/module is switched off\.?$/i.test(msg) || /route api\/.* could not be found/i.test(msg));
      if (res.status === 401 && typeof window !== 'undefined') {
        setToken(null);
      }
      throw err;
    }
    return data;
  } finally {
    if (isDataLoad) endDataLoad();
  }
}

export const apiGet = (p, opts) => api(p, opts);
export const apiPost = (p, body) => api(p, { method: 'POST', body });
export const apiPostForm = (p, formData) => api(p, { method: 'POST', formData });
export const apiPut = (p, body) => api(p, { method: 'PUT', body });
export const apiPatch = (p, body) => api(p, { method: 'PATCH', body });
export const apiDelete = (p) => api(p, { method: 'DELETE' });

export async function apiDownload(path, fileName) {
  const token = getToken();
  const headers = { Accept: 'application/octet-stream' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(`/api${path}`, { headers, cache: 'no-store' });

  if (!res.ok) {
    let data = null;
    try { data = await res.json(); } catch { /* response may not be JSON */ }
    if (res.status === 401) setToken(null);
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
}
