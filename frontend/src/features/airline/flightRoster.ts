import type { FlightRosterBooking } from './api';

export interface CabinSeatsRemaining {
  cabinClass: FlightRosterBooking['cabinClass'];
  seatsRemaining: number;
}

export function cabinSeatsRemaining(bookings: FlightRosterBooking[]): CabinSeatsRemaining[] {
  const remaining = new Map<CabinSeatsRemaining['cabinClass'], number>();
  for (const booking of bookings) {
    if (!remaining.has(booking.cabinClass)) {
      remaining.set(booking.cabinClass, booking.cabinSeatsRemaining);
    }
  }
  return Array.from(remaining, ([cabinClass, seatsRemaining]) => ({ cabinClass, seatsRemaining }));
}