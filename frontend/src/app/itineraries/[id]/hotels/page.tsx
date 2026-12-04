import type { Metadata } from 'next';
import { RequireRole } from '@/components/RequireRole';
import { HotelsTab } from '@/features/itineraries/hotels/HotelsTab';

export const metadata: Metadata = { title: 'Itinerary hotels | Travel Planning and Booking Platform' };

export default async function ItineraryHotelsPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <RequireRole roles={['USER']}>
      <HotelsTab id={id} />
    </RequireRole>
  );
}
