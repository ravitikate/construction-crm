'use client';

import { createContext, useContext, useState, useCallback } from 'react';

const ToastCtx = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);

  const push = useCallback((msg, type = 'ok') => {
    if (!msg) return; // swallowed (e.g. module-off 404 while the page shell shows its own notice)
    const id = Date.now() + Math.random();
    setToasts((t) => [...t, { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);

  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="toast-wrap">
        {toasts.map((t) => (
          <div key={t.id} className={`toast ${t.type === 'err' ? 'err' : t.type === 'ok' ? 'ok' : ''}`}>{t.msg}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export function useToast() {
  return useContext(ToastCtx);
}

export function errMsg(e) {
  if (e?.moduleOff) return ''; // module switched off — AppShell shows the notice instead of a toast
  if (e?.errors) {
    const first = Object.values(e.errors)[0];
    if (Array.isArray(first) && first[0]) return first[0];
  }
  return e?.message || 'Something went wrong';
}
