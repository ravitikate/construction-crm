import core from './core/nav';
import billing from './billing/nav';
import purchase from './purchase/nav';
import settings from './settings/nav';
import bidding from './bidding/nav';
import planning from './planning/nav';

/**
 * Frontend module registry — mirrors backend config/modules.php + the Modules
 * manager (Settings → Modules). Order here = order of sections in the sidebar.
 */
export const MODULE_LIST = [core, billing, purchase, settings, bidding, planning];

/**
 * Is a module enabled? The backend exposes `modules` flags on the auth payload
 * (/api/me → user.modules) sourced from the ModuleRegistry (DB-backed runtime
 * on/off state, managed from Settings → Modules). `core` is always on.
 */
export function moduleEnabled(key, user) {
  if (key === 'core') return true;
  if (key === 'purchase' && user?.modules && 'order' in user.modules) {
    return !!user.modules.order;
  }
  if (user?.modules && key in user.modules) return !!user.modules[key];
  return false;
}

/**
 * Which module owns which page path prefix — used to block pages of a
 * switched-off module and show a friendly "module is off" notice instead.
 */
export const PAGE_MODULE = [
  { prefix: '/budgets', module: 'billing' },
  { prefix: '/work-orders', module: 'billing' },
  { prefix: '/bills', module: 'billing' },
  { prefix: '/tax-bills', module: 'billing' },
  { prefix: '/approvals', module: 'billing' },
  { prefix: '/approvals-inbox', module: 'billing' },
  { prefix: '/notifications', module: 'billing' },
  { prefix: '/purchase-orders', module: 'purchase' },
  { prefix: '/settings/landing-page', module: 'settings' },
  { prefix: '/settings/branding', module: 'settings' },
  { prefix: '/settings/masters', module: 'settings' },
  { prefix: '/settings/wbs', module: 'settings' },
  { prefix: '/settings/display', module: 'settings' },
  { prefix: '/settings/notifications', module: 'settings' },
  { prefix: '/settings/email-templates', module: 'settings' },
  { prefix: '/accounts-queue', module: 'billing' },
  { prefix: '/billing-delay', module: 'billing' },
  { prefix: '/instance-debits', module: 'billing' },
  { prefix: '/settings/activity-log', module: 'settings' },
  { prefix: '/bidding', module: 'bidding' },
  { prefix: '/planning', module: 'planning' },
];

/** Module owning a pathname (null for core pages). Longest prefix wins. */
export function moduleForPath(pathname) {
  let match = null;
  for (const pm of PAGE_MODULE) {
    if (pathname === pm.prefix || pathname.startsWith(pm.prefix + '/')) {
      if (!match || pm.prefix.length > match.prefix.length) match = pm;
    }
  }
  return match ? match.module : null;
}

export function moduleLabel(key) {
  const m = MODULE_LIST.find((x) => x.key === key);
  return m ? m.label : key;
}
