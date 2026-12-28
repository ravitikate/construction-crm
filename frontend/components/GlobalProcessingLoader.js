'use client';

import { useEffect, useRef, useSyncExternalStore } from 'react';
import { usePathname } from 'next/navigation';
import { hasPendingDataLoads, subscribeToDataLoads } from '@/lib/loading';

/**
 * Always-mounted, zero-lag center-screen loader controlled directly via DOM class
 * so it paints in <1ms on click — never delayed behind React/Next.js rendering
 * and never intercepts or blocks <Link> navigation (pointer-events: none while navigating).
 */
export default function GlobalProcessingLoader() {
  const pending = useSyncExternalStore(subscribeToDataLoads, hasPendingDataLoads, () => false);
  const pathname = usePathname();
  const overlayRef = useRef(null);
  const navigatingRef = useRef(false);
  const safetyTimerRef = useRef(null);

  const syncDom = (isNavigating, isPending) => {
    const active = isNavigating || isPending;
    const el = overlayRef.current;
    if (el) {
      el.classList.toggle('is-visible', active);
      // Only block clicks while an API mutation/fetch is running, never during link navigation
      el.classList.toggle('is-blocking', isPending);
    }
    if (typeof document !== 'undefined') {
      document.body.classList.toggle('global-loader-active', active);
    }
  };

  // Sync whenever pending API count changes
  useEffect(() => {
    syncDom(navigatingRef.current, pending);
  }, [pending]);

  // Clear navigation flag immediately when route finishes changing
  useEffect(() => {
    navigatingRef.current = false;
    if (safetyTimerRef.current) {
      clearTimeout(safetyTimerRef.current);
      safetyTimerRef.current = null;
    }
    syncDom(false, pending);
  }, [pathname]); // eslint-disable-line react-hooks/exhaustive-deps

  // Show loader in <1ms directly on DOM when clicking any internal link.
  // NOTE: Do NOT bail out on e.defaultPrevented — Next.js <Link> always calls
  // event.preventDefault() to perform client-side SPA navigation!
  useEffect(() => {
    const onClick = (e) => {
      if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const anchor = e.target?.closest?.('a[href]');
      if (!anchor) return;
      const target = anchor.getAttribute('target');
      if (target && target !== '_self') return;
      const href = anchor.getAttribute('href');
      if (!href || href.startsWith('#') || href.startsWith('http') || href.startsWith('mailto:') || href.startsWith('tel:')) return;
      const cleanHref = href.split('?')[0].split('#')[0];
      if (cleanHref && cleanHref !== pathname) {
        navigatingRef.current = true;
        syncDom(true, hasPendingDataLoads());
        if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);
        safetyTimerRef.current = setTimeout(() => {
          navigatingRef.current = false;
          syncDom(false, hasPendingDataLoads());
        }, 6000);
      }
    };
    document.addEventListener('click', onClick, false);
    return () => {
      document.removeEventListener('click', onClick, false);
      if (safetyTimerRef.current) clearTimeout(safetyTimerRef.current);
    };
  }, [pathname]);

  // Cleanup body class on unmount
  useEffect(() => () => {
    if (typeof document !== 'undefined') {
      document.body.classList.remove('global-loader-active');
    }
  }, []);

  return (
    <div ref={overlayRef} className="global-center-loader" role="status" aria-live="polite" aria-busy="true">
      <div className="global-center-loader-card">
        <span className="spinner" />
        <span>Loading…</span>
      </div>
    </div>
  );
}
