'use client';

import { usePathname, useRouter } from 'next/navigation';
import { useRef, useState } from 'react';
import useSWR, { useSWRConfig } from 'swr';
import { useAuth } from '@/components/AuthProvider';
import { useToast } from '@/components/ToastProvider';
import { ApiError, api } from '@/lib/api';
import { toFriendlyError } from '@/lib/apiError';
import { loginUrl } from '@/lib/returnTo';
import { FORCED_PASSWORD_PATH } from '@/lib/roles';
import { ALL_FAVOURITES_KEY, FAVOURITES_PATH, loadAllFavourites, type Favourite, type FavouriteType } from './api';

export interface FavouriteButtonProps {
  type: FavouriteType;
  /** The hotel id or the public itinerary id. */
  itemId: string;
  /** The hotel name or itinerary title, so screen readers can tell the hearts apart. */
  itemName: string;
}

// U+FE0E asks for the text form of the heart, so it takes the button's colour instead of becoming an emoji.
const FILLED_HEART = '♥︎';
const EMPTY_HEART = '♡︎';

/**
 * BON-02: the heart that saves a hotel or a public itinerary to my favourites. Drop it on any page:
 *
 *   <FavouriteButton type="HOTEL" itemId={hotel.id} itemName={hotel.name} />
 *
 * Pressed means saved; the state comes from the server, so it survives a reload. A guest who presses it is
 * sent to log in and brought back to the same page (nothing is saved for them automatically).
 */
export function FavouriteButton({ type, itemId, itemName }: FavouriteButtonProps) {
  const { user, loading } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const toast = useToast();
  const { mutate: mutateAny } = useSWRConfig();
  // With a temporary password every favourites route answers 403, so nothing is read.
  const forced = !!user?.mustChangePassword;
  const all = useSWR<Favourite[]>(user && !forced ? ALL_FAVOURITES_KEY : null, loadAllFavourites);
  const [busy, setBusy] = useState(false);
  // State updates too late to stop a double click; the ref does not.
  const inFlight = useRef(false);

  const saved = all.data?.find((favourite) => favourite.type === type && favourite.itemId === itemId);
  const checking = loading || (!!user && all.isLoading);

  function showError(error: unknown) {
    const { message, hint } = toFriendlyError(error);
    toast.error(`${message} ${hint}`);
  }

  async function remove(favourite: Favourite) {
    try {
      await api(`${FAVOURITES_PATH}/${favourite.id}`, { method: 'DELETE' });
    } catch (error) {
      // 404: already removed elsewhere (another tab), which is what was asked for.
      if (!(error instanceof ApiError && error.statusCode === 404)) throw error;
    }
    await all.mutate((current) => current?.filter((f) => f.id !== favourite.id), { revalidate: false });
  }

  async function add() {
    const favourite = await api<Favourite>(FAVOURITES_PATH, { method: 'POST', body: { type, itemId } });
    await all.mutate((current) => current && [favourite, ...current.filter((f) => f.id !== favourite.id)], {
      revalidate: false,
    });
  }

  async function toggle() {
    if (loading || inFlight.current) return;
    if (!user) {
      // Read the query from the address bar, as RequireAuth does.
      router.push(loginUrl(`${pathname}${window.location.search}`));
      return;
    }
    if (forced) {
      router.push(FORCED_PASSWORD_PATH);
      return;
    }
    inFlight.current = true;
    setBusy(true);
    try {
      // Without the list we cannot know which way to toggle: load it, and leave the choice to the next press.
      if (!all.data) {
        // Not a bare all.mutate(): it swallows a failed read, and the press would then do nothing visible.
        await all.mutate(await loadAllFavourites(), { revalidate: false });
        return;
      }
      await (saved ? remove(saved) : add());
      // Every page of the favourites table, wherever it is showing.
      await mutateAny((key) => typeof key === 'string' && key.startsWith(`${FAVOURITES_PATH}?`));
    } catch (error) {
      // With the list loaded, a 404 can only come from saving (removing handles its own): the item is gone.
      if (all.data && error instanceof ApiError && error.statusCode === 404) {
        toast.error(`${itemName} is no longer available, so it was not saved.`);
      } else {
        showError(error);
      }
    } finally {
      inFlight.current = false;
      setBusy(false);
    }
  }

  return (
    // aria-busy rather than disabled: a disabled button loses keyboard focus while the request runs.
    <button
      type="button"
      className="btn btn-sm favourite-button"
      aria-pressed={!!saved}
      aria-label={`Favourite: ${itemName}`}
      aria-busy={busy || checking}
      onClick={() => void toggle()}
    >
      <span aria-hidden="true">{saved ? FILLED_HEART : EMPTY_HEART}</span>
      Favourite
    </button>
  );
}
