import type { FlightCabinClass, FlightDetails, FlightSearchItem } from '@/api/flights';
import type { FlightSelection } from './searchParams';

/**
 * FLT-12 round-trip selection: the chosen legs in the small shape the summary, the return filter and
 * the booking link need. Both the search result and the public flight details are normalised here, so
 * the panel does not care which one a leg came from.
 */
export interface FlightSummary {
  id: string;
  flightNumber: string;
  airlineName: string;
  departureAirport: string;
  arrivalAirport: string;
  departureAt: string;
  arrivalAt: string;
  departureTimeZone: string;
  arrivalTimeZone: string;
  currency: string;
  cabins: FlightSummaryCabin[];
}

export interface FlightSummaryCabin {
  cabinClass: FlightCabinClass;
  priceCents: number;
  availableSeats: number;
}

function cabinsOf(cabins: ReadonlyArray<{ cabinClass: FlightCabinClass; priceCents: number; availableSeats: number }>) {
  return cabins.map(({ cabinClass, priceCents, availableSeats }) => ({ cabinClass, priceCents, availableSeats }));
}

export function summaryFromSearchItem(flight: FlightSearchItem): FlightSummary {
  return {
    id: flight.id,
    flightNumber: flight.flightNumber,
    airlineName: flight.airline.name,
    departureAirport: flight.departureAirport,
    arrivalAirport: flight.arrivalAirport,
    departureAt: flight.departureAt,
    arrivalAt: flight.arrivalAt,
    departureTimeZone: flight.departureTimeZone,
    arrivalTimeZone: flight.arrivalTimeZone,
    currency: flight.currency,
    cabins: cabinsOf(flight.cabins),
  };
}

export function summaryFromDetails(flight: FlightDetails): FlightSummary {
  return {
    id: flight.id,
    flightNumber: flight.flightNumber,
    airlineName: flight.airline.name,
    departureAirport: flight.departureAirport.iataCode,
    arrivalAirport: flight.arrivalAirport.iataCode,
    departureAt: flight.departureAt,
    arrivalAt: flight.arrivalAt,
    departureTimeZone: flight.departureAirport.timeZone,
    arrivalTimeZone: flight.arrivalAirport.timeZone,
    currency: flight.currency,
    cabins: cabinsOf(flight.cabins),
  };
}

/** The chosen cabin with its price, or null while the leg (or that cabin) is not known. */
export function cabinOf(summary: FlightSummary | null, cabinClass: FlightCabinClass | undefined): FlightSummaryCabin | null {
  if (!summary || !cabinClass) return null;
  return summary.cabins.find((cabin) => cabin.cabinClass === cabinClass) ?? null;
}

/**
 * "Return search starts from the chosen outbound": a return flight that leaves before the outbound
 * lands cannot be taken, so it is not offered. ISO instants compare correctly across time zones.
 */
export function departsAfter(outboundArrivalAt: string, returnDepartureAt: string): boolean {
  const arrival = Date.parse(outboundArrivalAt);
  const departure = Date.parse(returnDepartureAt);
  return Number.isFinite(arrival) && Number.isFinite(departure) && departure > arrival;
}

/** Both legs for every traveller; the backend still reprices by passenger type at booking. */
export function tripTotalCents(outboundPriceCents: number, returnPriceCents: number | null, passengers: number): number {
  return (outboundPriceCents + (returnPriceCents ?? 0)) * passengers;
}

/**
 * FLT-12: the booking page takes the outbound in its path (the architecture's `/flights/[id]/book`)
 * and the rest of the trip in the query: one booking, two segments, one payment. Null until the
 * outbound leg is fully chosen.
 */
export function buildBookingHref(selection: FlightSelection, passengers: number): string | null {
  if (!selection.outboundId || !selection.outboundCabin) return null;
  const params = new URLSearchParams({ cabinClass: selection.outboundCabin, passengers: String(passengers) });
  if (selection.returnId && selection.returnCabin) {
    params.set('returnId', selection.returnId);
    params.set('returnCabinClass', selection.returnCabin);
  }
  return `/flights/${encodeURIComponent(selection.outboundId)}/book?${params.toString()}`;
}
