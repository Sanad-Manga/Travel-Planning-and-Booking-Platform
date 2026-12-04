import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { formatDayCount } from '@/features/itineraries/format';
import { loadPlaceNames, loadPublicItinerary } from '@/features/itineraries/explore/publicData';
import { PublicItineraryView } from '@/features/itineraries/explore/PublicItineraryView';

/**
 * ITN-21: a public itinerary, statically generated on its first visit and then served from the cache (ISR).
 * The owner making it private, public or deleting it drops the cached page at once (`refreshPublicPage`).
 * Other changes (an edit, an admin hiding it) show after 60 seconds plus one visit. Only public data is
 * cached; no cookies are sent.
 * The number must be written out here: Next.js reads it without running the file.
 */
export const revalidate = 60;

/** No trip is built ahead of time. */
export function generateStaticParams(): Array<{ id: string }> {
  return [];
}

type Params = Promise<{ id: string }>;

const SITE = 'Travel Planning and Booking Platform';

/** The same requests serve generateMetadata and the page: Next.js runs each once per render. */
async function load(params: Params) {
  const trip = await loadPublicItinerary((await params).id);
  if (!trip) notFound();
  return { trip, names: await loadPlaceNames(trip.countryCodes) };
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { trip, names } = await load(params);
  const countries = trip.countryCodes.map(names.country).join(', ');
  const length = trip.days.length > 0 ? `A ${trip.days.length}-day trip` : `A trip (${formatDayCount(0).toLowerCase()})`;
  const description = `${length} to ${countries}, shared by ${trip.author.name}.`;
  const photo = trip.days.flatMap((day) => day.activities).flatMap((activity) => activity.images)[0];
  return {
    title: `${trip.title} | Explore | ${SITE}`,
    description,
    authors: [{ name: trip.author.name }],
    alternates: { canonical: `/explore/${trip.id}` },
    openGraph: {
      type: 'article',
      title: trip.title,
      description,
      siteName: SITE,
      images: photo ? [{ url: photo.url, alt: trip.title }] : undefined,
    },
  };
}

export default async function PublicItineraryPage({ params }: { params: Params }) {
  const { trip, names } = await load(params);
  return <PublicItineraryView trip={trip} names={names} />;
}
