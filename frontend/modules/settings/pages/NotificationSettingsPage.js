'use client';
import SearchableSelect from '@/components/SearchableSelect';

import { useEffect, useState, useCallback } from 'react';
import AppShell from '@/components/AppShell';
import { apiGet, apiPut, apiPost } from '@/lib/api';
import { useToast, errMsg } from '@/components/Toast';
import { IcBellRing, IcSend } from '@/components/Icons';

const EVENT_LABELS = {
  abstract_submitted: 'Abstract submitted for approval',
  abstract_approved: 'Abstract approved (per level)',
  abstract_rejected: 'Abstract rejected',
  invoice_submitted: 'Tax invoice submitted',
  observation_raised: 'Observation raised / message added',
  payment_recorded: 'Payment recorded',
};
const CHANNEL_LABELS = { email: 'Email', sms: 'SMS', whatsapp: 'WhatsApp', push: 'Push (in-app)' };

export default function NotificationSettingsPage() {
  const toast = useToast();
  const [cfg, setCfg] = useState(null);
  const [mail, setMail] = useState({});
  const [debitStage, setDebitStage] = useState('both');
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState('');

  const load = useCallback(async () => {
    try {
      const d = await apiGet('/settings/notifications');
      setCfg(d.notification); setMail(d.mail || {}); setDebitStage(d.debit_stage || 'both');
    } catch (e) { toast(errMsg(e), 'err'); }
  }, [toast]);

  useEffect(() => { load(); }, [load]);

  if (!cfg) return <AppShell title="Settings"><div style={{ padding: 40, textAlign: 'center' }}><span className="spinner" /> Loading…</div></AppShell>;

  const setChannel = (ch, patch) => setCfg({ ...cfg, channels: { ...cfg.channels, [ch]: { ...cfg.channels[ch], ...patch } } });
  const setEvent = (ev, ch, val) => setCfg({ ...cfg, events: { ...cfg.events, [ev]: { ...cfg.events[ev], [ch]: val } } });

  const save = async () => {
    setBusy(true);
    try {
      const d = await apiPut('/settings/notifications', { channels: cfg.channels, events: cfg.events, mail, debit_stage: debitStage });
      setCfg(d.notification); setMail(d.mail || mail); setDebitStage(d.debit_stage || debitStage);
      toast('Notification settings saved — applies to every activity immediately');
    } catch (e) { toast(errMsg(e), 'err'); } finally { setBusy(false); }
  };

  const sendTest = async (channel) => {
    setTesting(channel);
    try {
      const d = await apiPost('/settings/notifications/test', { channel });
      toast(d.message || 'Test sent');
    } catch (e) { toast(errMsg(e), 'err'); } finally { setTesting(''); }
  };

  const events = Object.keys(EVENT_LABELS).filter((ev) => cfg.events[ev]);

  return (
    <AppShell title="Settings" crumbs={<><b>Home</b> • Settings • <b>Notification Settings</b></>}>
      <div className="page-head">
        <div>
          <h1>Notification Settings</h1>
          <span className="sub">Configure email, SMS, WhatsApp and push channels and which activities send on each channel</span>
        </div>
        <div className="actions">
          <button className="btn primary" disabled={busy} onClick={save}>{busy ? <span className="spinner" /> : 'Save settings'}</button>
        </div>
      </div>

      <div className="card card-pad mb14">
        <h3 className="card-title">SMTP / Email Configuration</h3>
        <div className="card-sub">Configure outgoing mail without editing .env. Credentials are stored server-side and masked after saving.</div>
        <div className="form-grid mt8">
          <div className="field"><label>Mailer</label><SearchableSelect className="input" value={mail.driver||'smtp'} onChange={e=>setMail({...mail,driver:e.target.value})}><option value="smtp">SMTP</option><option value="log">Log only (development)</option><option value="array">Array (testing)</option></SearchableSelect></div>
          <div className="field"><label>SMTP host</label><input className="input" value={mail.host||''} onChange={e=>setMail({...mail,host:e.target.value})} placeholder="smtp.example.com"/></div>
          <div className="field"><label>Port</label><input className="input" type="number" value={mail.port||587} onChange={e=>setMail({...mail,port:Number(e.target.value)})}/></div>
          <div className="field"><label>Encryption</label><SearchableSelect className="input" value={mail.encryption||'tls'} onChange={e=>setMail({...mail,encryption:e.target.value})}><option value="tls">TLS</option><option value="ssl">SSL</option><option value="none">None</option></SearchableSelect></div>
          <div className="field"><label>SMTP username</label><input className="input" value={mail.username||''} onChange={e=>setMail({...mail,username:e.target.value})}/></div>
          <div className="field"><label>SMTP password</label><input className="input" type="password" value={mail.password||''} placeholder="Leave masked value unchanged" onChange={e=>setMail({...mail,password:e.target.value})}/></div>
          <div className="field"><label>From address</label><input className="input" value={mail.from_address||''} onChange={e=>setMail({...mail,from_address:e.target.value})}/></div>
          <div className="field"><label>From name</label><input className="input" value={mail.from_name||''} onChange={e=>setMail({...mail,from_name:e.target.value})}/></div>
          <div className="field"><label>Debit entry stage</label><SearchableSelect className="input" value={debitStage} onChange={e=>setDebitStage(e.target.value)}><option value="abstract">At abstract stage only</option><option value="invoice">After tax invoice only</option><option value="both">Both stages</option></SearchableSelect></div>
        </div>
      </div>

      <div className="card card-pad mb14">
        <h3 className="card-title"><IcBellRing /> Channels</h3>
        <div className="card-sub">Turn a channel on/off globally and add its provider configuration</div>
        <div className="chan-grid mt8">
          {Object.keys(CHANNEL_LABELS).map((ch) => {
            const c = cfg.channels[ch] || {};
            return (
              <div key={ch} className="card card-pad" style={{ boxShadow: 'none' }}>
                <div className="flex-between">
                  <b>{CHANNEL_LABELS[ch]}</b>
                  <button type="button" role="switch" aria-checked={!!c.enabled} aria-label={`Toggle ${ch}`}
                    className={`switch ${c.enabled ? 'on' : ''}`}
                    onClick={() => setChannel(ch, { enabled: !c.enabled })}>
                    <span className="knob" />
                  </button>
                </div>
                <div className="muted" style={{ fontSize: 12, margin: '4px 0 10px' }}>
                  {c.enabled ? 'Active — events below will send on this channel' : 'Disabled'}
                </div>

                {ch === 'email' && (
                  <>
                    <div className="field mb8"><label>From address</label>
                      <input className="input sm" value={c.from_address || ''} placeholder="billing@yourdomain.com"
                        onChange={(e) => setChannel(ch, { from_address: e.target.value })} /></div>
                    <div className="field"><label>From name</label>
                      <input className="input sm" value={c.from_name || ''} placeholder="Visioner One"
                        onChange={(e) => setChannel(ch, { from_name: e.target.value })} /></div>
                    <div className="hint mt8">Uses the <span className="mono">MAIL_*</span> settings in backend/.env (Mailer: {typeof window !== 'undefined' ? '' : ''}see INSTALL.md §9).</div>
                  </>
                )}
                {ch === 'sms' && (
                  <>
                    <div className="field mb8"><label>Provider</label>
                      <input className="input sm" value={c.provider || ''} placeholder="msg91 / twilio / gupshup"
                        onChange={(e) => setChannel(ch, { provider: e.target.value })} /></div>
                    <div className="field mb8"><label>API key</label>
                      <input className="input sm" type="password" value={c.api_key || ''} placeholder="••••••"
                        onChange={(e) => setChannel(ch, { api_key: e.target.value })} /></div>
                    <div className="field"><label>Sender ID</label>
                      <input className="input sm" value={c.sender_id || ''} placeholder="BILBL"
                        onChange={(e) => setChannel(ch, { sender_id: e.target.value })} /></div>
                    <div className="hint mt8">Log-only until provider dispatch is wired in NotificationService.</div>
                  </>
                )}
                {ch === 'whatsapp' && (
                  <>
                    <div className="field mb8"><label>Provider</label>
                      <input className="input sm" value={c.provider || 'meta'} onChange={(e) => setChannel(ch, { provider: e.target.value })} /></div>
                    <div className="field mb8"><label>Access token</label>
                      <input className="input sm" type="password" value={c.token || ''} placeholder="••••••"
                        onChange={(e) => setChannel(ch, { token: e.target.value })} /></div>
                    <div className="field"><label>Phone number ID</label>
                      <input className="input sm" value={c.phone_number_id || ''} onChange={(e) => setChannel(ch, { phone_number_id: e.target.value })} /></div>
                    <div className="hint mt8">Meta Cloud API — logged until a live token is configured.</div>
                  </>
                )}
                {ch === 'push' && (
                  <div className="hint">In-app notifications: entries appear in the bell / notifications page and the activity feed for the recipient.</div>
                )}

                {ch === 'email' && (
                  <button type="button" className="btn xs icon-action mt8" disabled={testing === ch} aria-label="Send test email" title="Send test email" onClick={() => sendTest(ch)}>
                    {testing === ch ? <span className="spinner" /> : <IcSend />}
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <div className="card">
        <div className="card-pad" style={{ paddingBottom: 6 }}>
          <h3 className="card-title">Events × channels</h3>
          <div className="card-sub">Every activity in the billing workflow — tick the channels that should fire for it</div>
        </div>
        <div className="table-wrap">
          <table className="tbl event-tbl">
            <thead>
              <tr>
                <th>Activity</th>
                {Object.keys(CHANNEL_LABELS).map((ch) => (
                  <th key={ch} style={{ textAlign: 'center' }}>
                    {CHANNEL_LABELS[ch]}
                    {!(cfg.channels[ch]?.enabled) && <div className="hint" style={{ fontWeight: 400 }}>channel off</div>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {events.map((ev) => (
                <tr key={ev}>
                  <td><b>{EVENT_LABELS[ev]}</b><div className="hint mono" style={{ fontSize: 11 }}>{ev}</div></td>
                  {Object.keys(CHANNEL_LABELS).map((ch) => (
                    <td key={ch} style={{ textAlign: 'center' }}>
                      <input type="checkbox" checked={!!cfg.events[ev]?.[ch]}
                        onChange={(e) => setEvent(ev, ch, e.target.checked)} />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card card-pad" style={{ marginTop: 14 }}>
        <h3 className="card-title" style={{ marginBottom: 4 }}>How it works</h3>
        <ul className="muted" style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: 13, lineHeight: 1.7 }}>
          <li>Every send is written to <b>Notifications</b> (the log page) whatever the channel outcome.</li>
          <li><b>Email</b> goes out via the Laravel mailer (set <span className="mono">MAIL_MAILER=smtp</span> in backend/.env — see INSTALL.md §9).</li>
          <li><b>SMS</b> and <b>WhatsApp</b> are logged with the provider config saved here; plug the provider call in <span className="mono">NotificationService::dispatch()</span> to send for real.</li>
          <li><b>Push</b> = in-app notification entries visible in the bell / notifications page.</li>
        </ul>
      </div>
    </AppShell>
  );
}
