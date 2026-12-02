import type { Metadata } from 'next';
import { RequireRole } from '@/components/RequireRole';
import { PoliciesPage } from '@/features/airline/components/PoliciesPage';

export const metadata: Metadata = { title: 'Airline policies | Travel Planning and Booking Platform' };

export default function AirlinePoliciesPage() {
  return (
    <RequireRole roles={['AIRLINE_MODERATOR']}>
      <PoliciesPage />
    </RequireRole>
  );
}
