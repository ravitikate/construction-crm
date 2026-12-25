'use client';

import { useMemo, useState } from 'react';

const PAGE_SIZES = [10, 25, 50, 100];

/**
 * Client-side search + pagination hook for tables that receive an array of rows.
 * Renders only the active page slice so 1,000+ rows stay fast in the DOM.
 */
export function usePagedTable(rows, searchTextOf, options = {}) {
  const { defaultPageSize = 10 } = options;
  const [query, setQueryState] = useState('');
  const [statusFilter, setStatusFilterState] = useState('');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeState] = useState(defaultPageSize);

  const safeRows = Array.isArray(rows) ? rows : [];

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return safeRows.filter((row) => {
      if (statusFilter && String(row?.status || '') !== statusFilter) return false;
      if (!q) return true;
      const hay = String(searchTextOf(row) || '').toLowerCase();
      return hay.includes(q);
    });
  }, [safeRows, query, statusFilter, searchTextOf]);

  const totalCount = safeRows.length;
  const filteredCount = filtered.length;
  const totalPages = Math.max(1, Math.ceil(filteredCount / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const startIdx = (safePage - 1) * pageSize;
  const pageRows = filtered.slice(startIdx, startIdx + pageSize);

  const setQuery = (val) => {
    setQueryState(val);
    setPage(1);
  };

  const setStatusFilter = (val) => {
    setStatusFilterState(val);
    setPage(1);
  };

  const setPageSize = (val) => {
    const next = Number(val) || defaultPageSize;
    setPageSizeState(next);
    setPage(1);
  };

  const reset = () => {
    setQueryState('');
    setStatusFilterState('');
    setPage(1);
  };

  return {
    rows: pageRows,
    totalCount,
    filteredCount,
    page: safePage,
    totalPages,
    start: filteredCount === 0 ? 0 : startIdx + 1,
    end: Math.min(startIdx + pageSize, filteredCount),
    pageSize,
    query,
    statusFilter,
    isFiltered: Boolean(query.trim() || statusFilter),
    setQuery,
    setStatusFilter,
    setPage,
    setPageSize,
    reset,
  };
}

/**
 * Tracks expanded row keys for mobile accordion/collapsible table rows.
 */
export function useExpandableRows() {
  const [expanded, setExpanded] = useState(() => new Set());

  const toggle = (key) => {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const isOpen = (key) => expanded.has(key);
  const collapseAll = () => setExpanded(new Set());

  return { toggle, isOpen, collapseAll };
}

/**
 * Compact + / − toggle button shown inline on mobile (<= 720px) for collapsible table rows.
 */
export function RowToggle({ open, onClick, label = 'row' }) {
  return (
    <button
      type="button"
      className={`row-toggle-btn${open ? ' open' : ''}`}
      onClick={onClick}
      aria-expanded={open}
      aria-label={open ? `Collapse ${label}` : `Expand ${label}`}
      title={open ? 'Hide details' : 'Show details'}
    >
      {open ? '−' : '+'}
    </button>
  );
}

/**
 * Compact responsive search + optional status filter + page-size bar above a table.
 */
export function TableToolbar({ table, placeholder = 'Search…', statuses = null, statusLabel = (s) => s }) {
  if (!table || table.totalCount === 0) return null;

  return (
    <div className="tbl-toolbar">
      <div className="tbl-toolbar-search">
        <input
          type="search"
          className="input sm"
          value={table.query}
          onChange={(e) => table.setQuery(e.target.value)}
          placeholder={placeholder}
          aria-label={placeholder}
        />
      </div>
      <div className="tbl-toolbar-controls">
        {Array.isArray(statuses) && statuses.length > 0 && (
          <select
            className="input sm"
            value={table.statusFilter}
            onChange={(e) => table.setStatusFilter(e.target.value)}
            aria-label="Filter by status"
          >
            <option value="">All statuses</option>
            {statuses.map((s) => (
              <option key={s} value={s}>{statusLabel(s)}</option>
            ))}
          </select>
        )}
        <label className="tbl-size-label">
          <span className="muted">Show</span>
          <select
            className="input sm"
            value={table.pageSize}
            onChange={(e) => table.setPageSize(e.target.value)}
            aria-label="Rows per page"
          >
            {PAGE_SIZES.map((n) => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
        </label>
        {table.isFiltered && (
          <button type="button" className="btn xs" onClick={table.reset}>
            Clear
          </button>
        )}
      </div>
    </div>
  );
}

/**
 * Footer pagination bar showing active range and Prev / Next controls.
 */
export function TablePager({ table }) {
  if (!table || table.totalCount === 0) return null;

  return (
    <div className="pagination-controls tbl-pager">
      <span className="muted" style={{ fontSize: 12.5 }}>
        {table.filteredCount === 0
          ? `0 of ${table.totalCount.toLocaleString('en-IN')} matching`
          : `Showing ${table.start.toLocaleString('en-IN')}–${table.end.toLocaleString('en-IN')} of ${table.filteredCount.toLocaleString('en-IN')}${table.isFiltered ? ` (filtered from ${table.totalCount.toLocaleString('en-IN')})` : ''}`}
      </span>
      {table.totalPages > 1 && (
        <div className="flex" style={{ gap: 6, alignItems: 'center' }}>
          <button
            type="button"
            className="btn sm"
            disabled={table.page <= 1}
            onClick={() => table.setPage(table.page - 1)}
          >
            Prev
          </button>
          <span className="pill gray" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {table.page} / {table.totalPages}
          </span>
          <button
            type="button"
            className="btn sm"
            disabled={table.page >= table.totalPages}
            onClick={() => table.setPage(table.page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </div>
  );
}
