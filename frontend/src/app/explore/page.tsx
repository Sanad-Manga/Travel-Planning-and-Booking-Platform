import type { Metadata } from 'next';
import { Suspense } from 'react';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { PageHeader } from '@/components/PageHeader';
import { Spinner } from '@/components/Spinner';
import { ExploreSearch } from '@/features/itineraries/explore/ExploreSearch';

export const metadata: Metadata = {
  title: 'Explore itineraries | Travel Planning and Booking Platform',
  description: 'Search trips that other travellers have made public, and clone one to start your own.',
};

/** ITN-21: open to guests. The page itself is static; the search runs in the browser. */
export default function ExplorePage() {
  return (
    <>
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Explore' }]} />
      <PageHeader title="Explore itineraries" description="Trips that travellers have made public. Open one to see every day." />
      {/* ExploreSearch reads the filters with useSearchParams, which needs a Suspense boundary. */}
      <Suspense fallback={<Spinner label="Loading search" />}>
        <ExploreSearch />
      </Suspense>
    </>
  );
}
