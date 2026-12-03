'use client';

import type { ReactNode } from 'react';
import { RequireRole } from '@/components/RequireRole';
import { useAuth } from '@/components/AuthProvider';

export function HotelModeratorGate({
  children,
  initiallyAuthorized,
}: {
  children: ReactNode;
  initiallyAuthorized: boolean;
}) {
  const { loading } = useAuth();

  if (loading && initiallyAuthorized) return <>{children}</>;
  return <RequireRole roles={['HOTEL_MODERATOR']}>{children}</RequireRole>;
}
