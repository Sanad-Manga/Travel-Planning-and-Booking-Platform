import { toApiError } from '@/lib/api';

/**
 * Reads PUBLIC backend data for a statically generated (ISR) page. Unlike `serverApi`, it sends no cookies
 * and lets Next.js cache the answer for `revalidate` seconds, so one cached page can be served to everyone.
 * Never use it for data that depends on who is logged in.
 *
 * - 2xx: the data
 * - 404: `null`, so the page can call `notFound()`
 * - anything else: throws an `ApiError` (shown by the nearest error.tsx)
 */
export async function publicGet<T>(path: string, revalidate: number): Promise<T | null> {
  const response = await fetch(backendUrl(path), { headers: { Accept: 'application/json' }, next: { revalidate } });
  if (response.status === 404) return null;
  if (!response.ok) throw await toApiError(response);
  return (await response.json()) as T;
}

// Same rule as `serverApi` (lib/serverApi.ts keeps its copy private; asked the lead to export it).
function backendUrl(path: string): string {
  const base = (process.env.BACKEND_URL ?? 'http://localhost:3001').replace(/\/+$/, '');
  return `${base}${path.startsWith('/') ? '' : '/'}${path}`;
}
