import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';

export const metadata: Metadata = {
  title: 'Itinerary not found | Explore | Travel Planning and Booking Platform',
  robots: { index: false },
};

/** ITN-21: an unknown trip, a private one, or one hidden by an admin. All look the same on purpose. */
export default function PublicItineraryNotFound() {
  return (
    <>
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Explore', href: '/explore' }, { label: 'Itinerary not found' }]} />
      <PageHeader title="Itinerary not found" description="This trip does not exist or is not public." />
      <EmptyState title="Nothing to show here" description="Browse the trips that are public." action={{ label: 'Explore itineraries', href: '/explore' }} />
    </>
  );
}
