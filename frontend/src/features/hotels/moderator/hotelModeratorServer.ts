import type { AuthUser } from '@/components/AuthProvider';
import type { HotelProfile } from '@/api/hotels';
import { serverApi } from '@/lib/serverApi';

export interface ServerHotelProfile {
  hotelId: string | null;
  profile?: HotelProfile;
}

/** Load the moderator's hotel before rendering; a 401 is left for the browser session refresh flow. */
export async function loadModeratorHotelProfile(): Promise<ServerHotelProfile> {
  const me = await serverApi<AuthUser>('/auth/me');
  if (!me.ok || me.data.role !== 'HOTEL_MODERATOR' || !me.data.hotelId) return { hotelId: null };

  const hotelId = me.data.hotelId;
  const profile = await serverApi<HotelProfile>(`/hotels/${encodeURIComponent(hotelId)}`);
  return { hotelId, profile: profile.ok ? profile.data : undefined };
}
