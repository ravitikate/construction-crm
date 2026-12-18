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
