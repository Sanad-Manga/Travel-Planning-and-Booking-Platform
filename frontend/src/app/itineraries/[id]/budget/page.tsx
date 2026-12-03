import type { Metadata } from 'next';
import { RequireRole } from '@/components/RequireRole';
import { ItineraryBudget } from '@/features/itineraries/components/ItineraryBudget';

export const metadata: Metadata = { title: 'Itinerary budget | Travel Planning and Booking Platform' };

/** The budget tab of a private itinerary (ITN-14, ITN-16). */
export default async function ItineraryBudgetPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <RequireRole roles={['USER']}>
      <ItineraryBudget id={id} />
    </RequireRole>
  );
}
