'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/ToastProvider';
import { api, ApiError } from '@/lib/api';
import { toFriendlyError } from '@/lib/apiError';
import { loginUrl } from '@/lib/returnTo';
import type { Itinerary } from '../api';

/**
 * ITN-21: copy a public itinerary into my own list. A guest is sent to log in and comes back here. Only a
 * traveller has itineraries, so other roles are not offered it; the backend enforces that on every request.
 */
export function CloneButton({ id }: { id: string }) {
  const { user, loading } = useAuth();
  const router = useRouter();
  const toast = useToast();
  // Stays set after a success: the page is being left, and a second click would make a second copy.
  const [busy, setBusy] = useState(false);

  if (user && user.role !== 'USER') return null;

  async function clone() {
    if (!user) {
      router.push(loginUrl(`/explore/${id}`));
      return;
    }
    setBusy(true);
    try {
      const copy = await api<Itinerary>(`/api/itineraries/${encodeURIComponent(id)}/clone`, { method: 'POST' });
      toast.success('Copied to your itineraries. Your copy is private.');
      router.push(`/itineraries/${copy.id}`);
    } catch (error) {
      setBusy(false);
      if (error instanceof ApiError && error.statusCode === 404) {
        toast.error('This itinerary is no longer public, so it cannot be cloned.');
        return;
      }
      const { message, hint } = toFriendlyError(error);
      toast.error(`${message} ${hint}`);
    }
  }

  return (
    <button type="button" className="btn btn-primary" disabled={loading || busy} aria-busy={busy || undefined} onClick={() => void clone()}>
      Clone to my itineraries
    </button>
  );
}
