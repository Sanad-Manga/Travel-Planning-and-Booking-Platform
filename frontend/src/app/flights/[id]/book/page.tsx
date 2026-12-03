import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { flightDetailsKey, type FlightCabinClass, type FlightDetails } from '@/api/flights';
import { RequireRole } from '@/components/RequireRole';
import { ApiError } from '@/lib/api';
import { serverApi } from '@/lib/serverApi';
import { FlightBookingWizard } from '@/features/flights/FlightBookingWizard';
import { passengersFrom } from '@/features/flights/flightDetails';
import { isCabinClass, isFlightId } from '@/features/flights/searchParams';

export const metadata: Metadata = {
  title: 'Book a flight | Travel Planning and Booking Platform',
  robots: { index: false },
};

type SearchParams = Record<string, string | string[] | undefined>;

function one(value: string | string[] | undefined): string {
  return typeof value === 'string' ? value.trim() : '';
}

function cabinFrom(value: string | string[] | undefined): FlightCabinClass | null {
  const cabin = one(value).toUpperCase();
  return isCabinClass(cabin) ? cabin : null;
}

/**
 * FLT-19 / FLT-21 / FLT-22: the booking wizard for one flight. The flight is loaded on the server
 * (the same public GET /api/flights/:id as the details page) so it is in the first HTML; an unknown
 * flight is the friendly not-found route. The cabin, traveller count and any return leg come from
 * the booking link built by the search or the details page.
 */
export default async function FlightBookingPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<SearchParams>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  let initialFlight: FlightDetails | undefined;

  try {
    const result = await serverApi<FlightDetails>(flightDetailsKey(id));
    if (result.ok) initialFlight = result.data;
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 404) notFound();
    if (!(error instanceof ApiError || error instanceof TypeError)) throw error;
  }

  const returnCabinClass = cabinFrom(query.returnCabinClass);
  const returnId = one(query.returnId);
  const roundTrip = isFlightId(returnId) && returnCabinClass !== null;

  return (
    <div className="page">
      <RequireRole roles={['USER']}>
        <FlightBookingWizard
          key={id}
          id={id}
          cabinClass={cabinFrom(query.cabinClass)}
          passengers={passengersFrom(query.passengers)}
          returnId={roundTrip ? returnId : undefined}
          returnCabinClass={roundTrip ? returnCabinClass : null}
          initialFlight={initialFlight}
        />
      </RequireRole>
    </div>
  );
}
