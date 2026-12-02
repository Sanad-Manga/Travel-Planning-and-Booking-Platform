import type { Metadata } from 'next';
import { RequireRole } from '@/components/RequireRole';
import { FlightManage } from '@/features/airline/components/FlightManage';

export const metadata: Metadata = { title: 'Manage flight | Travel Planning and Booking Platform' };

export default async function ManageFlightPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <RequireRole roles={['AIRLINE_MODERATOR']}>
      <FlightManage flightId={id} />
    </RequireRole>
  );
}
