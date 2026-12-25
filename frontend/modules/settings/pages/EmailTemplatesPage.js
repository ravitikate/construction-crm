'use client';
import { useCallback, useEffect, useState } from 'react';
import AppShell from '@/components/AppShell';
import { apiGet, apiPut, apiPost } from '@/lib/api';
import { useAuth, hasPerm } from '@/lib/auth';
import { useToast, errMsg } from '@/components/Toast';

export default function EmailTemplatesPage() {
  const { user } = useAuth();
  const canEdit = !!(user?.is_admin || hasPerm(user, 'email_templates', 'edit') || hasPerm(user, 'email_templates', 'manage'));
  const toast = useToast(); const [rows, setRows] = useState([]); const [placeholders, setPlaceholders] = useState({}); const [busy, setBusy] = useState(false);
  const load = useCallback(async () => { try { const d = await apiGet('/settings/email-templates'); setRows(d.templates || []); setPlaceholders(d.placeholders || {}); } catch (e) { toast(errMsg(e), 'err'); } }, [toast]);
  useEffect(() => { load(); }, [load]);
  const patch = (id, p) => setRows(rs => rs.map(r => r.id === id ? { ...r, ...p } : r));
  const save = async r => { setBusy(true); try { await apiPut(`/settings/email-templates/${r.id}`, { subject:r.subject, body:r.body, is_active:r.is_active }); toast('Template saved'); } catch(e) { toast(errMsg(e),'err'); } finally {setBusy(false);} };
  const reset = async r => { try { await apiPost(`/settings/email-templates/${r.id}/reset`, {}); toast('Reset to default'); load(); } catch(e) {toast(errMsg(e),'err');} };
  return <AppShell title="Email Templates"><div className="page-head"><div><h1>Email Templates</h1><span className="sub">Automatic status-based email content. Use the placeholders shown below.</span></div></div>
    <div className="card card-pad mb14"><b>Available placeholders</b><div className="flex" style={{flexWrap:'wrap',gap:8,marginTop:10}}>{Object.entries(placeholders).map(([k,v])=><span className="badge" key={k}><code>{`{{${k}}}`}</code> — {v}</span>)}</div></div>
    {rows.map(r=><div className="card card-pad mb14" key={r.id}><div className="flex-between"><div><h3 style={{margin:'0 0 4px'}}>{r.label}</h3><span className="hint mono">event: {r.event_key}</span></div><label className="flex" style={{gap:8}}><input type="checkbox" disabled={!canEdit} checked={!!r.is_active} onChange={e=>patch(r.id,{is_active:e.target.checked})}/> Enabled</label></div>
      <div className="field mt8"><label>Subject</label><input className="input" readOnly={!canEdit} disabled={!canEdit} value={r.subject} onChange={e=>patch(r.id,{subject:e.target.value})}/></div>
      <div className="field mt8"><label>Email body</label><textarea className="input" rows={8} readOnly={!canEdit} disabled={!canEdit} value={r.body} onChange={e=>patch(r.id,{body:e.target.value})}/></div>
      {canEdit && <div className="actions mt8"><button className="btn" onClick={()=>reset(r)}>Reset default</button><button className="btn primary" disabled={busy} onClick={()=>save(r)}>Save template</button></div>}
    </div>)}
  </AppShell>;
}
