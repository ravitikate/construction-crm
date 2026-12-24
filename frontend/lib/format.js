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

export function fmtDate(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt)) return String(d);
  return dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function fmtDateTime(d) {
  if (!d) return '—';
  const dt = new Date(d);
  if (isNaN(dt)) return String(d);
  return dt.toLocaleString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export const statusLabel = {
  draft: 'Draft', in_approval: 'In Approval', approved: 'Approved', rejected: 'Rejected',
  validated: 'Validated', pending: 'Pending', submitted: 'Submitted',
};
