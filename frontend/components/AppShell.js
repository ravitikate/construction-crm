'use client';
import AppearanceMenu from '@/components/AppearanceMenu';
import SearchableSelect from '@/components/SearchableSelect';
import BrandLogo from '@/components/BrandLogo';

import Link from 'next/link';
import { createPortal } from 'react-dom';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState } from 'react';
import { useAuth, hasPerm } from '@/lib/auth';
import Modal from '@/components/Modal';
import { apiGet, apiPost } from '@/lib/api';
import { IcBell, IcBudget, IcChevron, IcLogout, IcMenu, IcOrder, IcPlus, IcBill, IcCart, IcCalendar, IcGavel, IcSettings, IcX } from '@/components/Icons';
import { MODULE_LIST, moduleEnabled, moduleForPath, moduleLabel } from '@/modules/registry';

const MODULE_ICONS = {
  estimate: IcBudget,
  order: IcOrder,
  billing: IcBill,
  account: IcBill,
  purchase: IcCart,
  settings: IcSettings,
  bidding: IcGavel,
  planning: IcCalendar,
};
const VENDOR_PAGES = ['/dashboard', '/work-orders', '/purchase-orders', '/bills', '/notifications'];

function itemVisible(item, user) {
  if (user.user_type === 'vendor') return VENDOR_PAGES.includes(item.href);
  if (item.superAdminOnly) return !!user.is_super_admin;
  if (item.adminOnly) return !!user.is_admin;
  return hasPerm(user, item.perm[0], item.perm[1]);
}

export default function AppShell({ children, title, crumbs }) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [open, setOpen] = useState(false);        // mobile drawer
  const [collapsed, setCollapsed] = useState(false); // sidebar collapsed (icons only)
  const [desktopViewport, setDesktopViewport] = useState(false);
  const [groups, setGroups] = useState({});
  const [flyout, setFlyout] = useState(null);
  const flyoutRef = useRef(null);
  const [instanceOpen, setInstanceOpen] = useState(false);
  const [instanceData, setInstanceData] = useState({ vendors: [], workOrders: [], users: [] });
  const [instanceForm, setInstanceForm] = useState({ assigned_user_id: '', vendor_id: '', work_order_id: '', head: '', amount: '', reason: '' });
  const [instanceBusy, setInstanceBusy] = useState(false);
  const [instanceMsg, setInstanceMsg] = useState('');       // expanded/collapsed per group label
  const instanceSearchTimers = useRef({});
  const instanceSearchSequence = useRef({});

  useEffect(() => {
    if (!loading && !user) router.replace('/login');
  }, [loading, user, router]);

  useEffect(() => {
    const updateViewport = () => setDesktopViewport(window.matchMedia('(min-width: 1081px)').matches);
    updateViewport();
    window.addEventListener('resize', updateViewport);
    return () => window.removeEventListener('resize', updateViewport);
  }, []);

  useEffect(() => { setOpen(false); setFlyout(null); }, [pathname]);

  useEffect(() => {
    if (!flyout) return undefined;

    const closeOutside = (event) => {
      const trigger = document.querySelector(`[data-module-toggle="${flyout.key}"]`);
      if (flyoutRef.current?.contains(event.target) || trigger?.contains(event.target)) return;
      setFlyout(null);
    };
    const closeOnEscape = (event) => {
      if (event.key === 'Escape') setFlyout(null);
    };
    const closeOnResize = () => setFlyout(null);

    document.addEventListener('pointerdown', closeOutside);
    document.addEventListener('keydown', closeOnEscape);
    window.addEventListener('resize', closeOnResize);
    return () => {
      document.removeEventListener('pointerdown', closeOutside);
      document.removeEventListener('keydown', closeOnEscape);
      window.removeEventListener('resize', closeOnResize);
    };
  }, [flyout]);

  useEffect(() => {
    if (!flyout || !flyoutRef.current) return;
    const rect = flyoutRef.current.getBoundingClientRect();
    const top = Math.max(12, Math.min(flyout.top, window.innerHeight - rect.height - 12));
    const left = Math.max(84, Math.min(flyout.left, window.innerWidth - rect.width - 12));
    if (top !== flyout.top || left !== flyout.left) {
      setFlyout((current) => current?.key === flyout.key ? { ...current, top, left } : current);
    }
  }, [flyout?.key, flyout?.left, flyout?.top]);

  useEffect(() => {
    try {
      const v = localStorage.getItem('buildbill_sidebar_collapsed');
      if (v === '1') setCollapsed(true);
      const g = JSON.parse(localStorage.getItem('buildbill_sidebar_modules') || '{}');
      if (g && typeof g === 'object' && !Array.isArray(g)) setGroups(g);
    } catch { /* ignore */ }
  }, []);

  const toggleCollapsed = () => {
    setCollapsed((v) => {
      try { localStorage.setItem('buildbill_sidebar_collapsed', v ? '0' : '1'); } catch { /* ignore */ }
      return !v;
    });
  };

  const toggleModule = (key, expanded) => {
    const next = { ...groups, [key]: !expanded };
    setGroups(next);
    try { localStorage.setItem('buildbill_sidebar_modules', JSON.stringify(next)); } catch {}
  };

  if (loading || !user) {
    return null;
  }

  const initials = user.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();

  // Merge cross-module sidebar groups (Settings, Estimate, Order, Billing, Account) cleanly into top-level sections.
  const enabledModules = MODULE_LIST.filter((m) => moduleEnabled(m.key, user));
  const collectGroup = (groupKey) => enabledModules
    .flatMap((m) => m.items.filter((item) => item.group && item.groupKey === groupKey).flatMap((item) => item.children))
    .filter((item) => itemVisible(item, user));

  const SPECIAL_GROUPS = [
    { groupKey: 'estimate-group', key: 'estimate', label: 'Estimate' },
    { groupKey: 'order-group', key: 'order', label: 'Order' },
    { groupKey: 'billing-group', key: 'billing', label: 'Billing' },
    { groupKey: 'account-group', key: 'account', label: 'Account' },
    { groupKey: 'settings-group', key: 'settings', label: 'Settings' },
  ];
  const specialKeys = new Set(SPECIAL_GROUPS.map((g) => g.groupKey));
  const specialSectionKeys = new Set(SPECIAL_GROUPS.map((g) => g.key));

  const sections = enabledModules.map((m) => ({
    ...m,
    items: m.items
      .filter((item) => !(item.group && specialKeys.has(item.groupKey)))
      .flatMap((item) => item.group ? item.children : [item])
      .filter((item) => itemVisible(item, user)),
  })).filter((m) => m.items.length && !specialSectionKeys.has(m.key));

  const coreSectionIndex = sections.findIndex((section) => section.key === 'core');
  let insertAt = coreSectionIndex !== -1 ? coreSectionIndex + 1 : 0;
  for (const g of SPECIAL_GROUPS) {
    // Automatically hide the sidebar group when its module is toggled OFF in Settings → Modules
    if (user?.modules && g.key in user.modules && !user.modules[g.key]) {
      continue;
    }
    const items = collectGroup(g.groupKey);
    if (items.length) {
      sections.splice(insertAt, 0, { key: g.key, label: g.label, items });
      insertAt += 1;
    }
  }

  const compactDesktop = collapsed && desktopViewport;
  const flyoutModule = sections.find((section) => section.key === flyout?.key);
  const isActive = (href) => pathname === href || pathname.startsWith(href + '/');
  const renderNavItems = (items) => items.map((item) => (
    <Link key={item.href} href={item.href} title={item.label}
      aria-current={isActive(item.href) ? 'page' : undefined}
      className={`nav-item ${isActive(item.href) ? 'active' : ''}`}>
      <item.icon /> <span className="lbl">{item.label}</span>
    </Link>
  ));
  const canInstanceDebit = !!(user.is_admin || user.can_instance_debit);
  const searchInstanceOptions = (key, endpoint, query, selectedId, filters = {}) => {
    clearTimeout(instanceSearchTimers.current[key]);
    const sequence = (instanceSearchSequence.current[key] || 0) + 1;
    instanceSearchSequence.current[key] = sequence;
    instanceSearchTimers.current[key] = setTimeout(async () => {
      try {
        const params = new URLSearchParams({ page: '1', per_page: '100', ...filters });
        if (query.trim()) params.set('search', query.trim());
        const result = await apiGet(`${endpoint}?${params}`, { silent: true });
        if (instanceSearchSequence.current[key] !== sequence) return;
        const rows = result.data || [];
        setInstanceData((previous) => {
          const selected = previous[key].find((item) => String(item.id) === String(selectedId));
          const preserved = selected && !rows.some((item) => String(item.id) === String(selected.id)) ? [selected] : [];
          return { ...previous, [key]: [...preserved, ...rows] };
        });
      } catch (error) {
        setInstanceMsg(error.message || 'Could not search options');
      }
    }, 250);
  };
  const openInstanceDebit = async () => {
    setInstanceOpen(true); setInstanceMsg('');
    try {
      const calls = [
        apiGet('/vendors?page=1&per_page=100'),
        apiGet('/work-orders?page=1&per_page=100'),
      ];
      if (user.is_admin) calls.push(apiGet('/users?user_type=team&page=1&per_page=100'));
      const [v,w,u] = await Promise.all(calls);
      setInstanceData({ vendors: v.data || v || [], workOrders: w.data || w || [], users: u?.data || u || [] });
      setInstanceForm(f => ({ ...f, assigned_user_id: user.is_admin ? (f.assigned_user_id || '') : user.id }));
    } catch(e) { setInstanceMsg(e.message || 'Could not load vendor/work-order lists'); }
  };
  const createInstanceDebit = async (e) => {
    e.preventDefault(); setInstanceBusy(true); setInstanceMsg('');
    try {
      await apiPost('/instance-debits', { ...instanceForm, amount: Number(instanceForm.amount), work_order_id: instanceForm.work_order_id || null });
      setInstanceMsg('Instance debit assigned. It will be applied on the assigned employee’s next matching bill action.');
      setInstanceForm(f => ({...f, head:'',amount:'',reason:''}));
    } catch(e) { setInstanceMsg(e.message || 'Unable to create instance debit'); }
    finally { setInstanceBusy(false); }
  };

  // Page guard: a switched-off module's page shows an "off" notice instead of content.
  const ownerModule = moduleForPath(pathname);
  const moduleBlocked = ownerModule && !moduleEnabled(ownerModule, user);

  return (
    <div className={`app-shell ${collapsed ? 'collapsed' : ''}`}>
      {open && <div className="sidebar-backdrop" onClick={() => setOpen(false)} />}
      <aside className={`sidebar ${open ? 'open' : ''}`}>
        <div className="sidebar-head">
          <Link href="/dashboard" className="logo" title="Visioner One">
            <BrandLogo className="sidebar-logo" alt="Visioner One" />
          </Link>
          <button type="button" className="collapse-btn" onClick={toggleCollapsed} title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} aria-expanded={!collapsed}>
            <IcChevron style={{ transform: collapsed ? 'rotate(0deg)' : 'rotate(180deg)', transition: 'transform .15s' }} />
          </button>
          <button type="button" className="sidebar-close-btn" onClick={() => setOpen(false)} aria-label="Close navigation">
            <IcX />
          </button>
        </div>

        <nav className="side-nav" aria-label="Main navigation">
          {sections.map((mod) => {
            const core = mod.key === 'core';
            const active = mod.items.some((item) => isActive(item.href));
            const expanded = core || (typeof groups[mod.key] === 'boolean' ? groups[mod.key] : active);
            const Icon = MODULE_ICONS[mod.key] || IcSettings;
            return (
              <section key={mod.key} className={`nav-block ${core ? 'core-nav-block' : ''}`} aria-label={mod.label}>
                {core ? <div className="nav-section"><span>Core</span></div> : (
                  <button type="button" className={`nav-parent module-toggle ${active ? 'active' : ''} ${(compactDesktop ? flyout?.key === mod.key : expanded) ? 'open' : ''}`}
                    aria-expanded={compactDesktop ? flyout?.key === mod.key : expanded} aria-controls={compactDesktop && flyout?.key !== mod.key ? undefined : `nav-module-${mod.key}`} aria-label={mod.label} title={mod.label}
                    data-module-toggle={mod.key}
                    onClick={(event) => {
                      if (compactDesktop) {
                        const rect = event.currentTarget.getBoundingClientRect();
                        const nextFlyout = { key: mod.key, top: rect.top, left: Math.min(rect.right + 10, window.innerWidth - 252) };
                        setFlyout((current) => current?.key === mod.key ? null : nextFlyout);
                      } else {
                        setFlyout(null);
                        toggleModule(mod.key, expanded);
                      }
                    }}>
                    <Icon /> <span className="lbl">{mod.label}</span>
                    <span className="chev"><IcChevron /></span>
                  </button>
                )}
                {(core || !compactDesktop) && (
                  <div id={`nav-module-${mod.key}`} hidden={!core && !expanded} className={core ? undefined : 'module-links'}>
                    {renderNavItems(mod.items)}
                  </div>
                )}
              </section>
            );
          })}
        </nav>
        <div className="spacer" />
      </aside>

      <div className="main-col">
        <header className="topbar">
          <button type="button" className="menu-btn" onClick={() => setOpen(true)} aria-label="Open menu" title="Open menu"><IcMenu /></button>
          <span className="page-title">{title || 'Visioner One'}</span>
          <span className="crumbs">{crumbs || <b>Home</b>}</span>
          <div className="right">
            <AppearanceMenu />
            {canInstanceDebit && <button type="button" className="btn sm icon-action" onClick={openInstanceDebit} aria-label="Create one-time instance debit" title="Create one-time instance debit"><IcPlus /></button>}
            <NotificationBell userId={user.id} />
            <div className="user-chip" title={user.email}>
              <span className="avatar">{initials}</span>
              <div>
                <div className="nm">{user.name}</div>
                <div className="rl">{user.role?.name || user.user_type}</div>
              </div>
            </div>
            <button type="button" className="btn sm icon-action" onClick={async () => { await logout(); router.replace('/login'); }} aria-label="Log out" title="Log out"><IcLogout /></button>
          </div>
        </header>
        <main className="content">
          {moduleBlocked ? (
            <div className="card card-pad" style={{ textAlign: 'center', padding: '56px 20px', maxWidth: 620, margin: '30px auto' }}>
              <div style={{ fontSize: 34 }}>⏸️</div>
              <h2 style={{ margin: '10px 0 6px', fontSize: 19 }}>{moduleLabel(ownerModule)} module is switched off</h2>
              <p className="muted" style={{ margin: '0 auto 16px', maxWidth: 460 }}>
                This page belongs to the <b>{moduleLabel(ownerModule)}</b> module, which is currently disabled.
                {user.is_admin
                  ? ' Turn it back on from Settings → Modules to use it again.'
                  : ' Ask your administrator to enable it if you need access.'}
              </p>
              {user.is_admin && (
                <Link className="btn primary" href="/settings/modules">Open Settings → Modules</Link>
              )}
            </div>
          ) : children}
        </main>
      </div>
      {compactDesktop && flyout && flyoutModule && typeof document !== 'undefined' && createPortal(
        <div ref={flyoutRef} id={`nav-module-${flyout.key}`} className="sidebar-flyout" role="region" aria-label={`${flyoutModule.label} navigation`} style={{ top: flyout.top, left: flyout.left }}>
          <div className="sidebar-flyout-title">{flyoutModule.label}</div>
          {renderNavItems(flyoutModule.items)}
        </div>,
        document.body
      )}
      {instanceOpen && <Modal title="Assign Instance Debit" onClose={()=>setInstanceOpen(false)} footer={<><button className="btn" onClick={()=>setInstanceOpen(false)}>Close</button><button className="btn primary" disabled={instanceBusy} onClick={()=>document.getElementById('instance-debit-form')?.requestSubmit()}>{instanceBusy?'Saving…':'Assign debit'}</button></>}><form id="instance-debit-form" className="form-grid" onSubmit={createInstanceDebit}>
        {user.is_admin && <div className="field span-full"><label>Employee *</label><SearchableSelect required className="input" value={instanceForm.assigned_user_id} onChange={e=>setInstanceForm({...instanceForm,assigned_user_id:e.target.value})} onSearchQuery={query=>searchInstanceOptions('users','/users',query,instanceForm.assigned_user_id,{user_type:'team'})}><option value="">Select employee</option>{instanceData.users.filter(x=>x.user_type!=='vendor').map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</SearchableSelect></div>}
        <div className="field span-full"><label>Vendor *</label><SearchableSelect required className="input" value={instanceForm.vendor_id} onChange={e=>setInstanceForm({...instanceForm,vendor_id:e.target.value,work_order_id:''})} onSearchQuery={query=>searchInstanceOptions('vendors','/vendors',query,instanceForm.vendor_id)}><option value="">Select vendor</option>{instanceData.vendors.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</SearchableSelect></div>
        <div className="field span-full"><label>Work order (optional)</label><SearchableSelect className="input" value={instanceForm.work_order_id} onChange={e=>setInstanceForm({...instanceForm,work_order_id:e.target.value})} onSearchQuery={query=>searchInstanceOptions('workOrders','/work-orders',query,instanceForm.work_order_id,instanceForm.vendor_id ? { vendor_id: instanceForm.vendor_id } : {})}><option value="">Any work order for vendor</option>{instanceData.workOrders.filter(x=>!instanceForm.vendor_id||String(x.vendor_id)===String(instanceForm.vendor_id)).map(x=><option key={x.id} value={x.id}>{x.order_number}</option>)}</SearchableSelect></div>
        <div className="field"><label>Debit head *</label><input required className="input" value={instanceForm.head} onChange={e=>setInstanceForm({...instanceForm,head:e.target.value})}/></div><div className="field"><label>Amount *</label><input required type="number" min="0.01" step="0.01" className="input" value={instanceForm.amount} onChange={e=>setInstanceForm({...instanceForm,amount:e.target.value})}/></div>
        <div className="field span-full"><label>Reason</label><input className="input" value={instanceForm.reason} onChange={e=>setInstanceForm({...instanceForm,reason:e.target.value})}/></div>{instanceMsg&&<div className="hint span-full">{instanceMsg}</div>}
      </form></Modal>}
    </div>
  );
}

/** Header notification bell with live count badge and clickable dropdown list. */
const NOTIF_CACHE_TTL_MS = 60000;
let notifCache = { userId: null, items: [], count: 0, ts: 0 };

function NotificationBell({ userId }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const sameUser = notifCache.userId === userId;
  const [items, setItems] = useState(sameUser ? notifCache.items : []);
  const [count, setCount] = useState(sameUser ? notifCache.count : 0);
  const ref = useRef(null);

  const loadNotifications = (force = false) => {
    if (!force && notifCache.userId === userId && notifCache.ts && Date.now() - notifCache.ts < NOTIF_CACHE_TTL_MS) {
      setItems(notifCache.items);
      setCount(notifCache.count);
      return;
    }
    apiGet('/notifications?page=1&per_page=10', { silent: true, fresh: force })
      .then((res) => {
        const list = Array.isArray(res) ? res : (res?.data || []);
        const total = res?.total ?? list.length;
        notifCache = { userId, items: list, count: total, ts: Date.now() };
        setItems(list);
        setCount(total);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadNotifications(false);
  }, [userId]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, []);

  const openItem = (n) => {
    setOpen(false);
    if (n.abstract_bill_id) router.push(`/bills/${n.abstract_bill_id}`);
    else router.push('/notifications');
  };

  return (
    <div ref={ref} style={{ position: 'relative' }}>
      <button type="button" className="btn sm ghost icon-action" aria-label="Notifications" title="Notifications"
        onClick={() => {
          setOpen((v) => {
            const next = !v;
            if (next) loadNotifications(true);
            return next;
          });
        }} style={{ position: 'relative', color: 'var(--text-2)' }}>
        <IcBell />
        {count > 0 && (
          <span style={{
            position: 'absolute', top: -4, right: -4, minWidth: 17, height: 17, padding: '0 4px',
            borderRadius: 99, background: 'var(--danger, #ef4444)', color: '#fff',
            fontSize: 10.5, fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', lineHeight: 1,
          }}>
            {count > 99 ? '99+' : count}
          </span>
        )}
      </button>
      {open && (
        <div className="card" style={{
          position: 'absolute', right: 0, top: 'calc(100% + 8px)', width: 320, maxHeight: 380,
          overflowY: 'auto', zIndex: 1000, boxShadow: '0 12px 32px rgba(0,0,0,0.28)',
        }}>
          <div className="card-pad flex-between" style={{ padding: '10px 14px', borderBottom: '1px solid var(--border)' }}>
            <b style={{ fontSize: 13 }}>Notifications ({count})</b>
            <Link href="/notifications" onClick={() => setOpen(false)} className="hl-link" style={{ fontSize: 12 }}>View all</Link>
          </div>
          {items.length === 0 ? (
            <div className="empty" style={{ padding: 20 }}>No notifications yet</div>
          ) : items.map((n) => (
            <button key={n.id} type="button" onClick={() => openItem(n)} style={{
              width: '100%', textAlign: 'left', background: 'none', border: 'none',
              borderBottom: '1px solid var(--border)', padding: '10px 14px', cursor: 'pointer', color: 'var(--text)',
            }}>
              <div style={{ fontSize: 12.5, fontWeight: 600 }}>{n.event || n.channel || 'Update'}</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>{n.message || n.subject || '—'}</div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
