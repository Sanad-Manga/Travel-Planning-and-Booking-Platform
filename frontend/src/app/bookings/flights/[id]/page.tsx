import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import {
  flightBookingKey,
  flightBookingsListKey,
  type FlightBookingDetails as FlightBookingSummary,
  type FlightBookingListItem,
  type FlightBookingsPage,
} from '@/api/flightBookings';
import { FlightBookingDetails } from '@/features/flights/bookings/FlightBookingDetails';
import { RequireRole } from '@/components/RequireRole';
import { ApiError } from '@/lib/api';
import { serverApi } from '@/lib/serverApi';

export const metadata: Metadata = { title: 'Flight booking details | Travel Planning and Booking Platform' };

type BookingPageData = FlightBookingSummary | FlightBookingListItem;
type ClosedBookingResult =
  | { kind: 'found'; booking: FlightBookingListItem }
  | { kind: 'missing' | 'unauthorized' };

async function findClosedBooking(id: string): Promise<ClosedBookingResult> {
  let totalPages = 1;
  for (let page = 1; page <= totalPages; page += 1) {
    const result = await serverApi<FlightBookingsPage>(flightBookingsListKey({ page, limit: 50 }));
    if (!result.ok) return { kind: 'unauthorized' };
    if (!Number.isSafeInteger(result.data.totalPages) || result.data.totalPages < 0 || !Array.isArray(result.data.items)) {
      throw new TypeError('The flight booking list returned an invalid page.');
    }
    const booking = result.data.items.find((item) => item.id === id);
    if (booking) return { kind: 'found', booking };
    totalPages = result.data.totalPages;
  }
  return { kind: 'missing' };
}

export default async function FlightBookingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  let initialBooking: BookingPageData | undefined;

  try {
    const result = await serverApi<FlightBookingSummary>(flightBookingKey(id));
    if (result.ok) initialBooking = result.data;
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 404) notFound();
    if (error instanceof ApiError && error.statusCode === 409) {
      let lookup: ClosedBookingResult;
      try {
        lookup = await findClosedBooking(id);
      } catch (lookupError) {
        if (lookupError instanceof ApiError && lookupError.statusCode === 403) {
          lookup = { kind: 'unauthorized' };
        } else {
          throw lookupError;
        }
      }
      if (lookup.kind === 'found') {
        initialBooking = lookup.booking;
      } else if (lookup.kind === 'missing') {
        notFound();
      }
    } else if (!(error instanceof ApiError && error.statusCode === 403)) {
      throw error;
    }
  }

  return (
    <div className="page">
      <RequireRole roles={['USER']}>
        <FlightBookingDetails key={id} id={id} initialBooking={initialBooking} />
      </RequireRole>
    </div>
  );
}
