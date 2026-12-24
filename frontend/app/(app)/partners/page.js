'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

/** Legacy route — Clients and Vendors are now separate pages. */
export default function PartnersRedirect() {
  const router = useRouter();
  useEffect(() => { router.replace('/clients'); }, [router]);
  return <div style={{ padding: 60, textAlign: 'center' }}><span className="spinner" /> Redirecting…</div>;
}
