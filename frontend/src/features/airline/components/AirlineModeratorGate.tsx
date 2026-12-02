'use client';

import type { ReactNode } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { RequireRole } from '@/components/RequireRole';

/** Lets the server-checked page render straight away; the browser session check still runs for everyone else. */
export function AirlineModeratorGate({ children, initiallyAuthorized }: { children: ReactNode; initiallyAuthorized: boolean }) {
  const { loading } = useAuth();
  if (loading && initiallyAuthorized) return <>{children}</>;
  return <RequireRole roles={['AIRLINE_MODERATOR']}>{children}</RequireRole>;
}
