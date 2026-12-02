'use client';

import { useAuth } from '@/components/AuthProvider';
import { RequireRole } from '@/components/RequireRole';
import type { Itinerary } from '../api';
import { ItineraryEditor } from './ItineraryEditor';

/**
 * The editor with the copy the server loaded. That copy lives in the page's own data, so it survives a
 * logout (and Back can bring it up again for whoever signs in next), unlike the SWR cache, which is
 * emptied (ACC-06). It is shown only while the session is still being checked (so it is in the first HTML)
 * or while the signed-in user is its author. Anyone else goes through the traveller guard without it.
 */
export function ServerLoadedItinerary({ initial }: { initial: Itinerary }) {
  const { user, loading } = useAuth();
  if (loading || user?.id === initial.authorId) return <ItineraryEditor id={initial.id} initial={initial} />;
  return (
    <RequireRole roles={['USER']}>
      <ItineraryEditor id={initial.id} />
    </RequireRole>
  );
}
