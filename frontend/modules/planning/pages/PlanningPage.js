'use client';

import AppShell from '@/components/AppShell';
import { IcCalendar } from '@/components/Icons';

export default function PlanningPage() {
  return (
    <AppShell title="Planning" crumbs={<><b>Home</b> • Planning</>}>
      <div className="page-head"><h1>Planning</h1></div>
      <div className="card card-pad" style={{ textAlign: 'center', padding: '60px 20px' }}>
        <div style={{ display: 'inline-flex', color: 'var(--text-3)' }}><IcCalendar /></div>
        <h3 style={{ margin: '12px 0 6px' }}>Planning module</h3>
        <p className="muted" style={{ maxWidth: 460, margin: '0 auto' }}>
          This module is installed but not enabled. Turn it on in <code>backend/config/modules.php</code>
          (<code>'planning' =&gt; ['enabled' =&gt; true]</code>) to expose <code>/api/plan-tasks</code> and
          schedule work per tower.
        </p>
      </div>
    </AppShell>
  );
}
