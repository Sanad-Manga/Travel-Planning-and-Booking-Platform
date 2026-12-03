import type { FlightDetails } from '@/api/flights';
import { MAX_PASSENGERS } from './searchParams';

/**
 * FLT-17: small, testable readings of the public flight-details answer. The page itself only lays them
 * out, so the wording ("1 seat left", "2 free checked bags") is decided once.
 */

export type FlightDetailsCabin = FlightDetails['cabins'][number];
export type FlightBaggageAllowance = FlightDetailsCabin['baggageAllowance'];

/** "Sold out", "1 seat left" or "12 seats left". */
export function seatsText(availableSeats: number): string {
  if (availableSeats <= 0) return 'Sold out';
  return `${availableSeats} ${availableSeats === 1 ? 'seat' : 'seats'} left`;
}

/** "1 free checked bag up to 23 kg", "2 free checked bags up to 23 kg each", or "No free checked bags". */
export function baggageText(allowance: FlightBaggageAllowance): string {
  const { freeBags, maxBagWeightKg } = allowance;
  if (freeBags <= 0) return 'No free checked bags';
  const bags = `${freeBags} free checked ${freeBags === 1 ? 'bag' : 'bags'}`;
  return freeBags === 1 ? `${bags} up to ${maxBagWeightKg} kg` : `${bags} up to ${maxBagWeightKg} kg each`;
}

/** The backend only sells seats on SCHEDULED flights; a departed or cancelled one is shown read-only. */
export function isBookable(status: string): boolean {
  return status === 'SCHEDULED';
}

/**
 * FLT-17: the passenger count carried from the search (`/flights/<id>?passengers=2`). Anything that is
 * not a whole number of at least 1 falls back to one traveller instead of breaking the booking link,
 * and a hand-edited link cannot ask for more than one booking may hold.
 */
export function passengersFrom(value: unknown): number {
  if (typeof value !== 'string') return 1;
  const text = value.trim();
  if (!/^\d+$/.test(text)) return 1;
  const count = Number(text);
  return Number.isSafeInteger(count) && count >= 1 ? Math.min(count, MAX_PASSENGERS) : 1;
}
