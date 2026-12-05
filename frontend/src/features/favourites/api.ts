import type { ResponseOf } from '@/api/types';
import { withQuery } from '@/api/types';
import { api } from '@/lib/api';

export type Favourite = ResponseOf<'/api/favourites'>['items'][number];
export type FavouriteType = Favourite['type'];

export const FAVOURITES_PATH = '/api/favourites';
/** SWR key of the complete list the heart buttons look themselves up in. */
export const ALL_FAVOURITES_KEY = 'favourites:all';

/** The largest page the backend allows (contracts section 3). */
const MAX_LIMIT = 50;

/**
 * BON-02: there is no "is this item saved?" route, so a heart needs the whole list. It is read once, page by
 * page, and shared by every button through the SWR cache.
 */
export async function loadAllFavourites(): Promise<Favourite[]> {
  const all: Favourite[] = [];
  for (let page = 1; ; page += 1) {
    // A background read: an expired session must not pull someone off a public page. Pressing a heart still does.
    const result = await api<ResponseOf<'/api/favourites'>>(withQuery(FAVOURITES_PATH, { page, limit: MAX_LIMIT }), {
      redirectOn401: false,
    });
    all.push(...result.items);
    if (page >= result.totalPages) return all;
  }
}
