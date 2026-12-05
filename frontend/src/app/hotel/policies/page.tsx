import type { Metadata } from 'next';
import { HotelPoliciesClient } from '@/features/hotels/moderator/HotelPoliciesClient';
import { loadModeratorHotelProfile } from '@/features/hotels/moderator/hotelModeratorServer';

export const metadata: Metadata = { title: 'Policies | Travel Planning and Booking Platform' };

export default async function HotelPoliciesPage() {
  const { hotelId, profile } = await loadModeratorHotelProfile();
  return <HotelPoliciesClient initialHotelId={hotelId} initialProfile={profile} />;
}
