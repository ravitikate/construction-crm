'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/lib/auth';
import { errMsg } from '@/components/Toast';
import BrandLogo from '@/components/BrandLogo';

export default function LoginPage() {
  const { user, login } = useAuth();
  const router = useRouter();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => { if (user) router.replace('/dashboard'); }, [user, router]);

  const submit = async (e) => {
    e?.preventDefault();
    setBusy(true); setError('');
    try {
      await login(username, password);
      router.replace('/dashboard');
    } catch (err) {
      setError(errMsg(err));
    } finally { setBusy(false); }
  };

  return (
    <div className="login-wrap">
      <div className="login-card">
        <div className="login-brand">
          <BrandLogo className="visioner-wordmark" alt="Visioner One — Construction CRM" width="250" />
        </div>
        <div className="card card-pad">
          <h2 style={{ margin: '0 0 4px', fontSize: 17 }}>Sign in</h2>
          <p className="card-sub">Budget → Work Order → RA Bill → Approval → Top Sheet</p>
          <form onSubmit={submit} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div className="field">
              <label>Username or email</label>
              <input className="input" value={username} onChange={(e) => setUsername(e.target.value)} autoFocus />
            </div>
            <div className="field">
              <label>Password</label>
              <input className="input" type="password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </div>
            {error && <div className="pill red" style={{ whiteSpace: 'normal' }}>{error}</div>}
            <button className="btn primary w100" disabled={busy} style={{ padding: '10px' }}>
              {busy ? <span className="spinner" /> : 'Sign in'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
