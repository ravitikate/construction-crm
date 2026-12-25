export function inr(n, withSymbol = true) {
  const num = Number(n || 0);
  const neg = num < 0;
  const fixed = Math.abs(num).toFixed(2);
  const [intPart, dec] = fixed.split('.');
  let last3 = intPart.slice(-3);
  let rest = intPart.slice(0, -3);
  if (rest) rest = rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  const out = (rest ? `${rest},` : '') + last3 + (dec !== '00' ? `.${dec}` : '');
  return `${neg ? '-' : ''}${withSymbol ? '₹ ' : ''}${out}`;
}

export function inrShort(n) {
  const num = Number(n || 0);
  if (Math.abs(num) >= 1e7) return `₹ ${(num / 1e7).toFixed(2)} Cr`;
  if (Math.abs(num) >= 1e5) return `₹ ${(num / 1e5).toFixed(2)} L`;
  return inr(num);
}

const TZ_STORAGE_KEY = 'v1_timezone';
const DEFAULT_TIMEZONE = 'Asia/Kolkata';

export function getActiveTimezone() {
  if (typeof window === 'undefined') return DEFAULT_TIMEZONE;
  try {
    return window.localStorage.getItem(TZ_STORAGE_KEY) || DEFAULT_TIMEZONE;
  } catch {
    return DEFAULT_TIMEZONE;
  }
}

export function setActiveTimezone(tz) {
  if (typeof window === 'undefined' || !tz) return;
  try {
    window.localStorage.setItem(TZ_STORAGE_KEY, String(tz));
  } catch { /* ignore storage errors */ }
}

function parseDate(d) {
  if (d instanceof Date) return d;
  if (typeof d === 'string') {
    const s = d.trim();
    // Laravel toDateTimeString() returns "YYYY-MM-DD HH:mm:ss" in UTC without a Z suffix.
    if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(s)) {
      return new Date(`${s.replace(' ', 'T')}Z`);
    }
  }
  return new Date(d);
}

export function fmtDate(d, tz) {
  if (!d) return '—';
  const dt = parseDate(d);
  if (isNaN(dt)) return String(d);
  const timeZone = tz || getActiveTimezone();
  try {
    return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone });
  } catch {
    return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
  }
}

export function fmtDateTime(d, tz) {
  if (!d) return '—';
  const dt = parseDate(d);
  if (isNaN(dt)) return String(d);
  const timeZone = tz || getActiveTimezone();
  try {
    return dt.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit', timeZone });
  } catch {
    return dt.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  }
}

export const statusLabel = {
  draft: 'Draft', in_approval: 'In Approval', approved: 'Approved', rejected: 'Rejected',
  validated: 'Validated', pending: 'Pending', submitted: 'Submitted',
};
