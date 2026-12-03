'use client';

import { useAuth } from '@/components/AuthProvider';

/**
 * The hotel of the signed-in hotel moderator, or null while loading or when the account has none.
 * The /hotel layout already lets only hotel moderators in; the backend checks the hotel again on every request.
 */
export function useModeratorHotelId(): { hotelId: string | null; loading: boolean } {
  const { user, loading } = useAuth();
  return { hotelId: user?.role === 'HOTEL_MODERATOR' ? user.hotelId ?? null : null, loading };
}
