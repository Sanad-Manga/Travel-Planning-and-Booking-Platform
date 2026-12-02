import { api } from '@/lib/api';
import type { BodyOf, ResponseOf, Schema } from '@/api/types';

export type CreateFlightBody = BodyOf<'/api/flights', 'post'>;
export type FlightCreated = ResponseOf<'/api/flights', 'post'>;

/** FLT-03: the airline moderator creates a flight for their own airline. Times are LOCAL to each airport. */
export function createFlight(body: CreateFlightBody): Promise<FlightCreated> {
  return api<FlightCreated>('/api/flights', { method: 'POST', body });
}

export type Airline = Schema<'AirlineResponseDto'>;
export type UpdateAirlineBody = BodyOf<'/api/airlines/{id}', 'patch'>;
export const airlineKey = (id: string) => `/api/airlines/${encodeURIComponent(id)}`;
export const flightCountKey = (status: string) => `/api/flights/mine?status=${status}&limit=1`;

/** FLT-01: the moderator edits their own airline's name or code. */
export function updateAirline(id: string, body: UpdateAirlineBody): Promise<Airline> {
  return api<Airline>(airlineKey(id), { method: 'PATCH', body });
}

export const FLIGHT_STATUSES = ['SCHEDULED', 'DEPARTED', 'CANCELLED'] as const;

export interface AirlineHomeData {
  airlineId: string | null;
  airline?: Airline;
  /** Number of my flights per status, when the server could read them. */
  counts?: Record<string, number>;
}

