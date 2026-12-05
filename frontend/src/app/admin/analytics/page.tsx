import type { Metadata } from 'next';
import { RequireRole } from '@/components/RequireRole';
import { AnalyticsClient } from './AnalyticsClient';

export const metadata: Metadata = { title: 'Analytics | Admin | Travel Planning and Booking Platform' };

/** BON-01: /admin/analytics, admins only (the admin layout checks too). */
export default function AnalyticsPage() {
  return (
    <RequireRole roles={['ADMIN']}>
      <AnalyticsClient />
    </RequireRole>
  );
}
