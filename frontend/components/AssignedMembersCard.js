'use client';

import { Fragment } from 'react';

function fmtLimit(limit, unit) {
  const n = Number(limit);
  if (!n) return '';
  const u = String(unit || 'days').toLowerCase();
  return u.startsWith('h') ? `${n}h` : `${n}d`;
}

export default function AssignedMembersCard({ members = [], approvalLevels = [] }) {
  if (!members.length) return null;

  const levelByUser = Object.fromEntries(
    (approvalLevels || []).map((l) => [Number(l.user_id), l])
  );
  const hasFlow = (approvalLevels || []).length > 0;

  const sorted = [...members].sort((a, b) => {
    const la = levelByUser[Number(a.id)]?.level ?? Number.MAX_SAFE_INTEGER;
    const lb = levelByUser[Number(b.id)]?.level ?? Number.MAX_SAFE_INTEGER;
    if (la !== lb) return la - lb;
    return String(a.name || '').localeCompare(String(b.name || ''));
  });

  return (
    <div className="card mb14" style={{ padding: '10px 14px' }}>
      <div className="flex-between" style={{ gap: 8, flexWrap: 'wrap', marginBottom: 8 }}>
        <div className="flex" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <h3 className="card-title" style={{ margin: 0, fontSize: 13 }}>
            Assigned members{hasFlow ? ' & approval flow' : ''}
          </h3>
          {!hasFlow && (
            <span className="pill red" style={{ fontSize: 10, padding: '1px 7px' }}>
              Approval not configured
            </span>
          )}
        </div>
        <span className="muted" style={{ fontSize: 11 }}>{members.length} member{members.length === 1 ? '' : 's'}</span>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
        {sorted.map((m, idx) => {
          const lvl = levelByUser[Number(m.id)];
          const roleName = m.role?.name || '';
          const deptDesig = [m.department?.name, m.designation?.name].filter(Boolean).join(' · ');
          const limitLabel = lvl ? fmtLimit(lvl.time_limit, lvl.time_unit) : '';
          const showArrow = lvl && idx < sorted.length - 1 && !!levelByUser[Number(sorted[idx + 1]?.id)];

          return (
            <Fragment key={m.id}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 7,
                  padding: '5px 10px',
                  borderRadius: 8,
                  border: `1px solid ${lvl ? 'color-mix(in srgb, var(--primary) 38%, var(--border))' : 'var(--border)'}`,
                  background: 'var(--surface-subtle)',
                  fontSize: 12,
                  lineHeight: 1.3,
                  maxWidth: '100%',
                }}
              >
                {lvl && (
                  <span
                    style={{
                      flex: '0 0 18px',
                      width: 18,
                      height: 18,
                      borderRadius: 999,
                      background: 'var(--primary)',
                      color: '#15151d',
                      fontSize: 10,
                      fontWeight: 800,
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    {lvl.level}
                  </span>
                )}
                <span style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
                  <b>{m.name}</b>
                  {roleName && <span style={{ color: 'var(--primary)', fontWeight: 600 }}> · {roleName}</span>}
                  {deptDesig && <span className="muted"> ({deptDesig})</span>}
                  {limitLabel && <span className="muted"> · {limitLabel}</span>}
                </span>
              </div>
              {showArrow && <span className="muted" aria-hidden="true" style={{ fontSize: 12 }}>→</span>}
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}
