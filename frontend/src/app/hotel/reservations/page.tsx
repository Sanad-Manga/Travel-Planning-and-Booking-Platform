import type { Metadata } from 'next';
import { HotelReservationsClient } from '@/features/hotels/moderator/HotelReservationsClient';

export const metadata: Metadata = { title: 'Reservations | Travel Planning and Booking Platform' };

export default function HotelReservationsPage() {
  return <HotelReservationsClient />;
}
