'use client';

export default function PaginationControls({ meta, itemCount, onPageChange, loading = false }) {
  if (!meta) return null;

  const page = Number(meta.current_page) || 1;
  const hasPrevious = meta.prev_page_url !== undefined ? Boolean(meta.prev_page_url) : page > 1;
  const hasNext = meta.next_page_url !== undefined ? Boolean(meta.next_page_url) : Boolean(meta.has_more_pages);

  return (
    <div className="pagination-controls">
      <span className="muted">
        Page {page} · {Number(itemCount) || 0} records shown{loading ? ' · loading…' : ''}
      </span>
      <div className="flex" style={{ gap: 6 }}>
        <button className="btn sm" disabled={!hasPrevious || loading} onClick={() => onPageChange(page - 1)}>Previous</button>
        <span className="pill gray">{page}</span>
        <button className="btn sm" disabled={!hasNext || loading} onClick={() => onPageChange(page + 1)}>Next</button>
      </div>
    </div>
  );
}
