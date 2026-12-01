import { api } from '@/lib/api';
import { withQuery } from './types';
import type { BodyOf, QueryOf, ResponseOf, Schema } from './types';

/**
 * HTL-11 / HTL-12: typed access to the public hotel search.
 *
 * The endpoint is paginated and the search form keeps every filter in the URL, so the page reads it
 * through `usePaginated` rather than calling this function in render. The function is still exported
 * here so the module follows the one-file-per-backend-module convention in `referenceData.ts`.
 */
export type HotelSearchQuery = QueryOf<'/api/hotels/search'>;
/** The query without pagination: what the form owns and the URL carries. */
export type HotelSearchFilters = Omit<HotelSearchQuery, 'page' | 'limit'>;
export type HotelSearchItem = Schema<'HotelSearchItemDto'>;
export type HotelSearchPage = ResponseOf<'/api/hotels/search'>;

/** The SWR cache key for the search (without `page`/`limit`; `usePaginated` adds those). */
export const hotelSearchKey = (query: HotelSearchQuery) => withQuery('/api/hotels/search', query);

export function searchHotels(query: HotelSearchQuery, signal?: AbortSignal): Promise<HotelSearchPage> {
  return api<HotelSearchPage>(hotelSearchKey(query), { signal });
}

export type CreateHotelBody = BodyOf<'/api/hotels', 'post'>;

export function createHotel(body: CreateHotelBody): Promise<ResponseOf<'/api/hotels', 'post'>> {
  return api('/api/hotels', { method: 'POST', body, retryOn401: false });
}
