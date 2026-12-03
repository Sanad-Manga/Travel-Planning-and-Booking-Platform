import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { RequireRole } from '@/components/RequireRole';
import { HotelReservationDetails } from '@/features/hotels/HotelReservationDetails';
import { hotelBookingDetailsKey, type HotelBookingDetails } from '@/api/hotelBookings';
import { ApiError } from '@/lib/api';
import { serverApi } from '@/lib/serverApi';

export const metadata: Metadata = { title: 'Hotel reservation | Travel Planning and Booking Platform' };

export default async function HotelReservationDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  let initialBooking: HotelBookingDetails | undefined;

  try {
    const result = await serverApi<HotelBookingDetails>(hotelBookingDetailsKey(id));
    if (result.ok) initialBooking = result.data;
  } catch (error) {
    if (error instanceof ApiError && error.statusCode === 404) notFound();
    if (!(error instanceof ApiError || error instanceof TypeError)) throw error;
  }

  return (
    <RequireRole roles={['USER']}>
      <HotelReservationDetails id={id} initialBooking={initialBooking} />
    </RequireRole>
  );
}
