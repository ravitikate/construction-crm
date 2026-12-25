'use client';

export default function FyBarChart({ chart }) {
  if (!chart) return null;
  const points = chart.points || [];
  const maxVal = Math.max(1, ...points.flatMap((p) => [Number(p.a || 0), Number(p.b || 0)]));
  const totalA = points.reduce((s, p) => s + Number(p.a || 0), 0);
  const totalB = points.reduce((s, p) => s + Number(p.b || 0), 0);
  const fmt = (v) => (chart.format === 'currency'
    ? `₹ ${Number(v || 0).toLocaleString('en-IN', { maximumFractionDigits: 0 })}`
    : Number(v || 0).toLocaleString('en-IN'));

  return (
    <div>
      <div className="flex" style={{ gap: 14, flexWrap: 'wrap', fontSize: 11.5, marginBottom: 8 }}>
        <span className="flex" style={{ gap: 6, alignItems: 'center' }}>
          <span style={{ width: 9, height: 9, borderRadius: 2, background: chart.color_a || 'var(--green)', display: 'inline-block' }} />
          <span className="muted">{chart.series_a}:</span>
          <b style={{ fontVariantNumeric: 'tabular-nums' }}>{fmt(totalA)}</b>
        </span>
        <span className="flex" style={{ gap: 6, alignItems: 'center' }}>
          <span style={{ width: 9, height: 9, borderRadius: 2, background: chart.color_b || 'var(--red)', display: 'inline-block' }} />
          <span className="muted">{chart.series_b}:</span>
          <b style={{ fontVariantNumeric: 'tabular-nums' }}>{fmt(totalB)}</b>
        </span>
      </div>

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(12, minmax(0, 1fr))',
          gap: 5,
          alignItems: 'end',
          height: 118,
          padding: '6px 2px 0',
          borderBottom: '1px solid var(--border)',
          background: 'linear-gradient(to bottom, transparent 49%, color-mix(in srgb, var(--border) 38%, transparent) 50%, transparent 51%)',
        }}
      >
        {points.map((p) => {
          const a = Number(p.a || 0);
          const b = Number(p.b || 0);
          const hA = a > 0 ? Math.max(8, Math.round((a / maxVal) * 102)) : 3;
          const hB = b > 0 ? Math.max(8, Math.round((b / maxVal) * 102)) : 3;
          return (
            <div
              key={p.label}
              title={`${p.label}: ${chart.series_a} ${fmt(a)} / ${chart.series_b} ${fmt(b)}`}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', minWidth: 0 }}
            >
              <div style={{ display: 'flex', alignItems: 'end', gap: 2, height: 108, width: '100%', justifyContent: 'center' }}>
                <div
                  style={{
                    width: '40%',
                    maxWidth: 14,
                    height: hA,
                    borderRadius: '3px 3px 0 0',
                    background: a > 0 ? (chart.color_a || 'var(--green)') : 'color-mix(in srgb, var(--border) 55%, transparent)',
                    transition: 'height 0.25s ease',
                  }}
                />
                <div
                  style={{
                    width: '40%',
                    maxWidth: 14,
                    height: hB,
                    borderRadius: '3px 3px 0 0',
                    background: b > 0 ? (chart.color_b || 'var(--red)') : 'color-mix(in srgb, var(--border) 55%, transparent)',
                    transition: 'height 0.25s ease',
                  }}
                />
              </div>
            </div>
          );
        })}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(12, minmax(0, 1fr))', gap: 5, marginTop: 4 }}>
        {points.map((p) => (
          <div key={p.label} className="muted" style={{ fontSize: 10, textAlign: 'center', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {p.label}
          </div>
        ))}
      </div>
    </div>
  );
}
