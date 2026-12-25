'use client';

import { useAuth } from '@/lib/auth';
import DashboardPage from '@/modules/core/pages/DashboardPage';
import CustomDashboardPage from '@/modules/core/pages/CustomDashboardPage';

export default function MainDashboardRoute() {
  const { user } = useAuth();
  if (user?.user_type === 'vendor') {
    return <DashboardPage />;
  }
  return <CustomDashboardPage />;
}
