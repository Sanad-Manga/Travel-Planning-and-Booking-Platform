import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { flightDetailsKey, type FlightDetails } from '@/api/flights';
import { ApiError } from '@/lib/api';
import { serverApi } from '@/lib/serverApi';
import { FlightDetailsClient } from '@/features/flights/FlightDetailsClient';
import { passengersFrom } from '@/features/flights/flightDetails';

export const metadata: Metadata = { title: 'Flight details | Travel Planning and Booking Platform' };

type SearchParams = Record<string, string | string[] | undefined>;

/**
 * FLT-17: the public flight page. The server asks the public `GET /api/flights/:id` first, so the
 * flight is in the first HTML; an unknown flight is the friendly not-found route. A 401 or a failed
 * server call falls back to the client, which retries the same endpoint with Retry.
 */
export default async function FlightDetailsPage({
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

  return (
    <FlightDetailsClient
      key={id}
      id={id}
      passengers={passengersFrom(query.passengers)}
      initialFlight={initialFlight}
    />
  );
}
