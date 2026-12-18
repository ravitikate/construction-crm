'use client';

import AppShell from '@/components/AppShell';
import { IcGavel } from '@/components/Icons';

export default function BiddingPage() {
  return (
    <AppShell title="Bidding" crumbs={<><b>Home</b> • Bidding</>}>
      <div className="page-head"><h1>Bids & Tenders</h1></div>
      <div className="card card-pad" style={{ textAlign: 'center', padding: '60px 20px' }}>
        <div style={{ display: 'inline-flex', color: 'var(--text-3)' }}><IcGavel /></div>
        <h3 style={{ margin: '12px 0 6px' }}>Bidding module</h3>
        <p className="muted" style={{ maxWidth: 460, margin: '0 auto' }}>
          This module is installed but not enabled. Turn it on in <code>backend/config/modules.php</code>
          (<code>'bidding' =&gt; ['enabled' =&gt; true]</code>) to expose <code>/api/bids</code> and start
          capturing vendor quotations against budgets.
        </p>
      </div>
    </AppShell>
  );
}
