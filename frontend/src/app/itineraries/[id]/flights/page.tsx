import type { Metadata } from 'next';
import { RequireRole } from '@/components/RequireRole';
import { FlightsTab } from '@/features/itineraries/flights/FlightsTab';

export const metadata: Metadata = { title: 'Itinerary flights | Travel Planning and Booking Platform' };

export default async function ItineraryFlightsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <RequireRole roles={['USER']}>
      <FlightsTab id={id} />
    </RequireRole>
  );
}
