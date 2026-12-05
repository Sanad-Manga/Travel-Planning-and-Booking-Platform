import type { Page, Schema } from '@/api/types';
import { toApiError } from '@/lib/api';

/**
 * ITN-21: reads PUBLIC data while Next.js builds the statically generated (ISR) itinerary page. Unlike
 * `serverApi` it sends no cookies and lets Next.js cache the answer, so one cached page can serve everyone.
 * Never use it for data that depends on who is logged in. Server code only.
 */
export type PublicItinerary = Schema<'PublicItineraryDto'>;
type Country = Schema<'CountryResponseDto'>;
type City = Schema<'CityResponseDto'>;

/** How long a cached public page may be served before the next visit refreshes it. */
export const PUBLIC_REVALIDATE_SECONDS = 60;
/** Country and city names almost never change. */
const NAMES_REVALIDATE_SECONDS = 3600;
const PAGE_LIMIT = 50;
const MAX_PAGES = 20;

function backendUrl(path: string): string {
  return `${(process.env.BACKEND_URL ?? 'http://localhost:3001').replace(/\/+$/, '')}${path}`;
}

async function publicGet<T>(path: string, revalidate: number): Promise<T> {
  const response = await fetch(backendUrl(path), { headers: { Accept: 'application/json' }, next: { revalidate } });
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as T;
}

/** The public view of one itinerary, or `null` when there is nothing public to show (also for a bad id). */
export async function loadPublicItinerary(id: string): Promise<PublicItinerary | null> {
  try {
    return await publicGet<PublicItinerary>(`/api/itineraries/public/${encodeURIComponent(id)}`, PUBLIC_REVALIDATE_SECONDS);
  } catch (error) {
    const status = (error as { statusCode?: number }).statusCode;
    if (status === 404 || status === 400) return null;
    throw error;
  }
}

async function everyPage<T>(path: string): Promise<T[]> {
  const join = path.includes('?') ? '&' : '?';
  const read = (page: number) => publicGet<Page<T>>(`${path}${join}page=${page}&limit=${PAGE_LIMIT}`, NAMES_REVALIDATE_SECONDS);
  const first = await read(1);
  const last = Math.min(first.totalPages, MAX_PAGES);
  const rest = await Promise.all(Array.from({ length: Math.max(last - 1, 0) }, (_, index) => read(index + 2)));
  return [first, ...rest].flatMap((page) => page.items);
}

/**
 * Country and city names, so the cached HTML says "Cairo" and not "cairo". A name that cannot be read falls
 * back to the code or id: a missing name must not take the whole page down.
 */
export async function loadPlaceNames(countryCodes: string[]) {
  const orNothing = <T,>(list: Promise<T[]>) => list.catch((): T[] => []);
  const [countries, ...cityLists] = await Promise.all([
    orNothing(everyPage<Country>('/api/countries')),
    ...countryCodes.map((code) => orNothing(everyPage<City>(`/api/cities?countryCode=${encodeURIComponent(code)}`))),
  ]);
  const countryNames = new Map((countries as Country[]).map((country) => [country.code, country.name]));
  const cityNames = new Map((cityLists as City[][]).flat().map((city) => [city.cityId, city.name]));
  return {
    country: (code: string) => countryNames.get(code) ?? code,
    city: (cityId: string) => cityNames.get(cityId) ?? cityId,
  };
}

export type PlaceNames = Awaited<ReturnType<typeof loadPlaceNames>>;
