'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { hasPendingDataLoads, subscribeToDataLoads } from '@/lib/loading';

export default function GlobalProcessingLoader() {
  const pending = useSyncExternalStore(subscribeToDataLoads, hasPendingDataLoads, () => false);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!pending) {
      setVisible(false);
      return undefined;
    }

    const timer = setTimeout(() => setVisible(true), 180);
    return () => clearTimeout(timer);
  }, [pending]);

  if (!visible) return null;

  return (
    <div className="processing-overlay" role="status" aria-live="polite">
      <span className="spinner" />
      <span>Loading data…</span>
    </div>
  );
}
