import type { Metadata } from 'next';
import { RequireRole } from '@/components/RequireRole';
import { HotelReservationsList } from '@/features/hotels/HotelReservationsList';

export const metadata: Metadata = { title: 'My hotel reservations | Travel Planning and Booking Platform' };

export default function HotelReservationsPage() {
  return (
    <RequireRole roles={['USER']}>
      <HotelReservationsList />
    </RequireRole>
  );
}
