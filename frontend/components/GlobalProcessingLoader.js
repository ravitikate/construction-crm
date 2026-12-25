'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { hasPendingDataLoads, subscribeToDataLoads } from '@/lib/loading';

/**
 * Single immediate center-screen loader with soft dimmed backdrop opacity.
 * Triggers instantly on internal link clicks, API requests, and downloads.
 */
export default function GlobalProcessingLoader() {
  const pending = useSyncExternalStore(subscribeToDataLoads, hasPendingDataLoads, () => false);
  const pathname = usePathname();
  const [navigating, setNavigating] = useState(false);

  // Stop navigation loader as soon as route changes
  useEffect(() => {
    setNavigating(false);
  }, [pathname]);

  // Trigger instant feedback when clicking any internal link
  useEffect(() => {
    const onClick = (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = e.target?.closest?.('a[href]');
      if (!anchor) return;
      const target = anchor.getAttribute('target');
      if (target && target !== '_self') return;
      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('http') || href.startsWith('mailto:') || href.startsWith('tel:')) return;
      const cleanHref = href.split('?')[0].split('#')[0];
      if (cleanHref && cleanHref !== pathname) {
        setNavigating(true);
      }
    };
    document.addEventListener('click', onClick, true);
    return () => document.removeEventListener('click', onClick, true);
  }, [pathname]);

  // Safety timeout so loader never gets stuck
  useEffect(() => {
    if (!navigating) return undefined;
    const t = setTimeout(() => setNavigating(false), 8000);
    return () => clearTimeout(t);
  }, [navigating]);

  if (!pending && !navigating) return null;

  return (
    <div className="global-center-loader" role="status" aria-live="polite" aria-busy="true">
      <div className="global-center-loader-card">
        <span className="spinner" />
        <span>Loading…</span>
      </div>
    </div>
  );
}
