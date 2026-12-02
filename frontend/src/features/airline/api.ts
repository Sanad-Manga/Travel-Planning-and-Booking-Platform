import { api } from '@/lib/api';
import type { BodyOf, ResponseOf, Schema } from '@/api/types';

export type CreateFlightBody = BodyOf<'/api/flights', 'post'>;
export type FlightCreated = ResponseOf<'/api/flights', 'post'>;

/** FLT-03: the airline moderator creates a flight for their own airline. Times are LOCAL to each airport. */
export function createFlight(body: CreateFlightBody): Promise<FlightCreated> {
  return api<FlightCreated>('/api/flights', { method: 'POST', body });
}

export type BaggagePolicy = Schema<'BaggagePolicyResponseDto'>;
export type CancellationPolicy = Schema<'CancellationPolicyResponseDto'>;

/** FLT-08: replaces the airline's extra-baggage policy (price of one extra bag in cents, and how many a passenger may add). */
export function setBaggagePolicy(airlineId: string, body: BodyOf<'/api/airlines/{id}/baggage-policy', 'put'>): Promise<BaggagePolicy> {
  return api<BaggagePolicy>(`/api/airlines/${airlineId}/baggage-policy`, { method: 'PUT', body });
}

/** FLT-09: replaces the airline's cancellation refund tiers. An empty list means nothing is refunded. */
export function setCancellationPolicy(airlineId: string, cancellationTiers: Schema<'AirlineCancellationTierDto'>[]): Promise<CancellationPolicy> {
  return api<CancellationPolicy>(`/api/airlines/${airlineId}/cancellation-policy`, { method: 'PUT', body: { cancellationTiers } });
}
