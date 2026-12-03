import { api } from '@/lib/api';
import type { BodyOf, ResponseOf, Schema } from './types';

/**
 * FLT-19 / FLT-21 / FLT-22: creating a flight booking.
 *
 * `POST /api/flight-bookings` is the only endpoint that both holds the seats and stores the
 * passenger and baggage details, so the booking wizard uses it instead of the seats-only
 * `POST /api/flight-bookings/hold`. The answer already contains the hold expiry, the total and the
 * booking id the checkout page needs.
 */
export type CreateFlightBookingBody = BodyOf<'/api/flight-bookings', 'post'>;
export type FlightBooking = ResponseOf<'/api/flight-bookings', 'post'>;
export type BookingPassenger = Schema<'BookingPassengerDto'>;
export type ExtraBag = Schema<'ExtraBagDto'>;

/** POST /api/flight-bookings (role USER, verified email). */
export function createFlightBooking(body: CreateFlightBookingBody): Promise<FlightBooking> {
  return api<FlightBooking>('/api/flight-bookings', { method: 'POST', body });
}
