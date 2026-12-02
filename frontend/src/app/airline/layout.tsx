import type { ReactNode } from 'react';
import type { AuthUser } from '@/components/AuthProvider';
import { AirlineAreaShell } from '@/features/airline/components/AirlineAreaShell';
import { AirlineModeratorGate } from '@/features/airline/components/AirlineModeratorGate';
import { serverApi } from '@/lib/serverApi';

export default async function AirlineLayout({ children }: { children: ReactNode }) {
  const me = await serverApi<AuthUser>('/auth/me');
  const initiallyAuthorized = me.ok && me.data.role === 'AIRLINE_MODERATOR' && !me.data.mustChangePassword;
  return (
    <AirlineModeratorGate initiallyAuthorized={initiallyAuthorized}>
      <AirlineAreaShell>{children}</AirlineAreaShell>
    </AirlineModeratorGate>
  );
}
