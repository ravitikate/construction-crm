'use client';

import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { api, getToken, setToken } from './api';

const AuthCtx = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    if (!getToken()) { setUser(null); setLoading(false); return; }
    try {
      const d = await api('/me');
      setUser(d.user);
    } catch {
      setToken(null); setUser(null);
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { refresh(); }, [refresh]);

  // Auto-logout immediately when backend returns 401 (expired token/session)
  // or when another browser tab logs out.
  useEffect(() => {
    const forceLogout = () => {
      setToken(null);
      setUser(null);
      setLoading(false);
      const p = window.location.pathname;
      if (p !== '/login' && p !== '/') {
        window.location.replace('/login?expired=1');
      }
    };
    const onExpired = () => forceLogout();
    const onStorage = (e) => {
      if (e.key === 'buildbill_token' && !e.newValue) {
        setUser(null);
        const p = window.location.pathname;
        if (p !== '/login' && p !== '/') {
          window.location.replace('/login');
        }
      }
    };
    // Silently re-check session validity when the user returns to this tab.
    const onVisible = () => {
      if (document.visibilityState === 'visible' && getToken()) {
        api('/me', { silent: true }).catch(() => {
          // 401 triggers buildbill:session-expired automatically
        });
      }
    };
    window.addEventListener('buildbill:session-expired', onExpired);
    window.addEventListener('storage', onStorage);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('buildbill:session-expired', onExpired);
      window.removeEventListener('storage', onStorage);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  const login = async (username, password) => {
    const d = await api('/login', { method: 'POST', body: { username, password } });
    setToken(d.token);
    setUser(d.user);
    return d.user;
  };

  const logout = async () => {
    try { await api('/logout', { method: 'POST' }); } catch {}
    setToken(null); setUser(null);
  };

  return <AuthCtx.Provider value={{ user, loading, login, logout, refresh }}>{children}</AuthCtx.Provider>;
}

export function useAuth() {
  return useContext(AuthCtx);
}

/** Check permission: hasPerm(user, 'bills', 'create'). Admin passes everything. */
export function hasPerm(user, module, action) {
  if (!user) return false;
  if (user.is_admin) return true;
  if (!user.permissions) return false;
  return user.permissions.some((p) => (p.module === module && p.action === action) || p.module === '*');
}
