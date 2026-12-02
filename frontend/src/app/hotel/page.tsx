import type { Metadata } from 'next';
import { HotelHomeClient } from '@/features/hotels/moderator/HotelHomeClient';
import { loadModeratorHotelProfile } from '@/features/hotels/moderator/hotelModeratorServer';

export const metadata: Metadata = { title: 'Hotel | Travel Planning and Booking Platform' };

export default async function HotelPage() {
  const { hotelId, profile } = await loadModeratorHotelProfile();
  return <HotelHomeClient initialHotelId={hotelId} initialProfile={profile} />;
}
