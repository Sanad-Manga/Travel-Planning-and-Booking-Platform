import type { Metadata } from 'next';
import { RequireRole } from '@/components/RequireRole';
import { itineraryPath, type Itinerary } from '@/features/itineraries/api';
import { ItineraryEditor } from '@/features/itineraries/components/ItineraryEditor';
import { ItineraryNotFound, isMissing } from '@/features/itineraries/components/ItineraryNotFound';
import { ServerLoadedItinerary } from '@/features/itineraries/components/ServerLoadedItinerary';
import { ApiError } from '@/lib/api';
import { serverApi, type ServerResult } from '@/lib/serverApi';

export const metadata: Metadata = { title: 'Itinerary | Travel Planning and Booking Platform' };

/**
 * A private itinerary, rendered on the server (dynamic SSR). With data, the server has already proved the
 * viewer owns it (only the owner gets a 200), so the days are in the first HTML. Otherwise the browser loads
 * it behind the traveller guard: on a 401 that refreshes the session or sends the viewer to log in, and a
 * server or network failure gets a "Try again" there.
 */
export default async function ItineraryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let result: ServerResult<Itinerary> | null = null;
  try {
    result = await serverApi<Itinerary>(itineraryPath(id));
  } catch (error) {
    if (isMissing(error)) return <ItineraryNotFound />;
    // Anything else (including the framework's own signals) must not be swallowed.
    if (!(error instanceof ApiError || error instanceof TypeError)) throw error;
  }

  if (result?.ok) return <ServerLoadedItinerary initial={result.data} />;
  return (
    <RequireRole roles={['USER']}>
      <ItineraryEditor id={id} />
    </RequireRole>
  );
}
