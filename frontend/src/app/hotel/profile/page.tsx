import type { Metadata } from 'next';
import { HotelProfileClient } from '@/features/hotels/moderator/HotelProfileClient';
import { loadModeratorHotelProfile } from '@/features/hotels/moderator/hotelModeratorServer';

export const metadata: Metadata = { title: 'Hotel profile | Travel Planning and Booking Platform' };

export default async function HotelProfilePage() {
  const { hotelId, profile } = await loadModeratorHotelProfile();
  return <HotelProfileClient initialHotelId={hotelId} initialProfile={profile} />;
}
