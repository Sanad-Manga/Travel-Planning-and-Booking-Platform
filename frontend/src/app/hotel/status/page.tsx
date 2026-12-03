import type { Metadata } from 'next';
import { HotelRoomStatusClient } from '@/features/hotels/moderator/HotelRoomStatusClient';

export const metadata: Metadata = { title: 'Room availability | Travel Planning and Booking Platform' };

export default function HotelStatusPage() {
  return <HotelRoomStatusClient />;
}
