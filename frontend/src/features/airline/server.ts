import type { AuthUser } from '@/components/AuthProvider';
import { serverApi } from '@/lib/serverApi';
import { airlineKey, FLIGHT_STATUSES, flightCountKey, type AirlineHomeData, type Airline } from './api';

/** Reads the moderator's airline and flight counts while the page renders. A 401 leaves it to the browser to load and refresh. */
export async function loadAirlineHome(): Promise<AirlineHomeData> {
  const me = await serverApi<AuthUser>('/auth/me');
  if (!me.ok || me.data.role !== 'AIRLINE_MODERATOR' || !me.data.airlineId) return { airlineId: null };
  const airlineId = me.data.airlineId;
  const [airline, ...flights] = await Promise.all([
    serverApi<Airline>(airlineKey(airlineId).replace(/^\/api/, '')),
    ...FLIGHT_STATUSES.map((status) => serverApi<{ total: number }>(flightCountKey(status).replace(/^\/api/, ''))),
  ]);
  const counts = flights.every((result) => result.ok)
    ? Object.fromEntries(FLIGHT_STATUSES.map((status, index) => [status, (flights[index] as { ok: true; data: { total: number } }).data.total]))
    : undefined;
  return { airlineId, airline: airline.ok ? airline.data : undefined, counts };
}
