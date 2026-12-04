import { api } from '@/lib/api';
import { withQuery } from '@/api/types';
import type { BodyOf, Page, QueryOf, ResponseOf, Schema } from '@/api/types';

export type CreateFlightBody = BodyOf<'/api/flights', 'post'>;
export type FlightCreated = ResponseOf<'/api/flights', 'post'>;

/** FLT-03: the airline moderator creates a flight for their own airline. Times are LOCAL to each airport. */
export function createFlight(body: CreateFlightBody): Promise<FlightCreated> {
  return api<FlightCreated>('/api/flights', { method: 'POST', body });
}

export type FlightDetails = ResponseOf<'/api/flights/{id}', 'get'>;
export type FlightRosterBooking = Schema<'FlightRosterBookingDto'>;
export type FlightRosterQuery = QueryOf<'/api/flights/{id}/bookings'>;
export type FlightRosterPage = ResponseOf<'/api/flights/{id}/bookings'>;
export type MyFlight = Schema<'FlightResponseDto'>;
export type MyFlightsQuery = QueryOf<'/api/flights/mine'>;
export type MyFlightsPage = ResponseOf<'/api/flights/mine'>;
export type UpdateFlightBody = BodyOf<'/api/flights/{id}', 'patch'>;
// The committed Swagger snapshot does not list GET /flights/:id/cabins yet, so its page is typed from the cabin schema.
export type Cabin = Schema<'CabinResponseDto'>;
export type CabinPage = Page<Cabin>;
export type CreateCabinBody = BodyOf<'/api/flights/{id}/cabins', 'post'>;
export type UpdateCabinBody = BodyOf<'/api/flights/{id}/cabins/{cabinId}', 'patch'>;
export type FlightCancellation = ResponseOf<'/api/flights/{id}/cancel', 'post'>;

export const flightKey = (id: string) => `/api/flights/${encodeURIComponent(id)}`;
export const flightRosterKey = (id: string, query?: FlightRosterQuery) =>
  withQuery(`/api/flights/${encodeURIComponent(id)}/bookings`, query);
export function listFlightRoster(id: string, query: FlightRosterQuery = {}): Promise<FlightRosterPage> {
  return api<FlightRosterPage>(flightRosterKey(id, query));
}
export const flightPassengerExportPath = (id: string) =>
  `/api/flights/${encodeURIComponent(id)}/passengers/export`;
export const myFlightsKey = (query?: MyFlightsQuery) => withQuery('/api/flights/mine', query);
export function listMyFlights(query: MyFlightsQuery = {}): Promise<MyFlightsPage> {
  return api<MyFlightsPage>(myFlightsKey(query));
}
/** All cabins of one flight (a flight has at most four, one per class). */
export const cabinsKey = (id: string) => `/api/flights/${encodeURIComponent(id)}/cabins?limit=50`;

/** FLT-05: change the route or times of a SCHEDULED flight. Times are LOCAL to each airport. */
export function updateFlight(id: string, body: UpdateFlightBody): Promise<unknown> {
  return api(`/api/flights/${encodeURIComponent(id)}`, { method: 'PATCH', body });
}

/** FLT-04: add a cabin class to a flight. */
export function addCabin(id: string, body: CreateCabinBody): Promise<Cabin> {
  return api<Cabin>(`/api/flights/${encodeURIComponent(id)}/cabins`, { method: 'POST', body });
}

/** FLT-04: change seats, price or baggage of a cabin. Seats cannot drop below the ones already booked or held. */
export function updateCabin(id: string, cabinId: string, body: UpdateCabinBody): Promise<Cabin> {
  return api<Cabin>(`/api/flights/${encodeURIComponent(id)}/cabins/${encodeURIComponent(cabinId)}`, { method: 'PATCH', body });
}

/** FLT-06: cancel the flight. The backend cancels every booking and refunds them in full. */
export function cancelFlight(id: string): Promise<FlightCancellation> {
  return api<FlightCancellation>(`/api/flights/${encodeURIComponent(id)}/cancel`, { method: 'POST', body: { confirm: true } });
}

export type BaggagePolicy = Schema<'BaggagePolicyResponseDto'>;
export type CancellationPolicy = Schema<'CancellationPolicyResponseDto'>;

export const airlinePoliciesKey = (airlineId: string) => `/api/airlines/${encodeURIComponent(airlineId)}/policies`;
export type AirlinePolicies = ResponseOf<'/api/airlines/{id}/policies', 'get'>;

/** FLT-08: replaces the airline's extra-baggage policy (price of one extra bag in cents, and how many a passenger may add). */
export function setBaggagePolicy(airlineId: string, body: BodyOf<'/api/airlines/{id}/baggage-policy', 'put'>): Promise<BaggagePolicy> {
  return api<BaggagePolicy>(`/api/airlines/${airlineId}/baggage-policy`, { method: 'PUT', body });
}

/** FLT-09: replaces the airline's cancellation refund tiers. An empty list means nothing is refunded. */
export function setCancellationPolicy(airlineId: string, cancellationTiers: Schema<'AirlineCancellationTierDto'>[]): Promise<CancellationPolicy> {
  return api<CancellationPolicy>(`/api/airlines/${airlineId}/cancellation-policy`, { method: 'PUT', body: { cancellationTiers } });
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
