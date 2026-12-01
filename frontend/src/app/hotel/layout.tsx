import type { ReactNode } from 'react';
import type { AuthUser } from '@/components/AuthProvider';
import { HotelModeratorGate } from '@/features/hotels/moderator/HotelModeratorGate';
import { HotelAreaShell } from '@/features/hotels/moderator/HotelAreaShell';
import { serverApi } from '@/lib/serverApi';

export default async function HotelLayout({ children }: { children: ReactNode }) {
  const me = await serverApi<AuthUser>('/auth/me');
  const initiallyAuthorized = me.ok && me.data.role === 'HOTEL_MODERATOR' && !me.data.mustChangePassword;

  return (
    <HotelModeratorGate initiallyAuthorized={initiallyAuthorized}>
      <HotelAreaShell>{children}</HotelAreaShell>
    </HotelModeratorGate>
  );
}
