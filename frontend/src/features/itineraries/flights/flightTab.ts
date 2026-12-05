import { z } from 'zod';
import { CABIN_CLASSES, isRealDate, MAX_PASSENGERS } from '@/features/flights/searchParams';

export interface FlightTabValues {
  departureAirport: string;
  tripType: 'ONE_WAY' | 'ROUND_TRIP';
  departureDate: string;
  returnDate: string;
  passengers: string;
  /** Empty means any cabin. */
  cabinClass: string;
}

export type FlightTabErrors = Partial<Record<keyof FlightTabValues, string>>;

interface TripDates {
  startDate: string;
  days: ReadonlyArray<{ date: string }>;
}

/** ITN-26: out on the start date, back on the date of the last day. */
export function flightDefaults(trip: TripDates): FlightTabValues {
  return {
    departureAirport: '',
    tripType: 'ROUND_TRIP',
    departureDate: trip.startDate,
    returnDate: trip.days.at(-1)?.date ?? trip.startDate,
    passengers: '1',
    cabinClass: '',
  };
}

const date = z.string().refine(isRealDate, 'Choose a real date.');

const schema = z.object({
  departureAirport: z.string().regex(/^[A-Z]{3}$/, 'Choose the airport you fly from.'),
  departureDate: date,
  passengers: z.string().refine((value) => /^\d+$/.test(value.trim()) && Number(value) >= 1 && Number.isSafeInteger(Number(value)), 'Enter a whole number of 1 or more.')
    .refine((value) => !(Number(value) > MAX_PASSENGERS), `A booking can hold at most ${MAX_PASSENGERS} passengers.`),
});

/** The client-side checks. The backend validates every search again. */
export function validateFlightTab(values: FlightTabValues): FlightTabErrors {
  const errors: FlightTabErrors = {};
  const result = schema.safeParse(values);
  if (!result.success) {
    for (const issue of result.error.issues) errors[issue.path[0] as keyof FlightTabValues] ??= issue.message;
  }
  if (values.tripType === 'ROUND_TRIP') {
    if (!isRealDate(values.returnDate)) errors.returnDate = 'Choose a real date.';
    else if (isRealDate(values.departureDate) && values.returnDate < values.departureDate) errors.returnDate = 'Must be on or after the outbound date.';
  }
  return errors;
}

/** The address of a search. The same names as the API query. */
export function flightTabQuery(values: FlightTabValues): string {
  const params = new URLSearchParams({ departureAirport: values.departureAirport, tripType: values.tripType, departureDate: values.departureDate });
  if (values.tripType === 'ROUND_TRIP') params.set('returnDate', values.returnDate);
  params.set('passengers', values.passengers.trim());
  if (values.cabinClass) params.set('cabinClass', values.cabinClass);
  return params.toString();
}

/** The API query of a complete search, without paging. */
export interface FlightTabSearch {
  departureAirport: string;
  tripType: FlightTabValues['tripType'];
  departureDate: string;
  returnDate?: string;
  passengers: number;
  cabinClass?: string;
}

/** Reads the address without trusting it. `search` is null until it holds a complete, valid search. */
export function parseFlightTab(params: Pick<URLSearchParams, 'get'>, trip: TripDates): { values: FlightTabValues; search: FlightTabSearch | null } {
  const defaults = flightDefaults(trip);
  const cabin = params.get('cabinClass') ?? '';
  const values: FlightTabValues = {
    departureAirport: params.get('departureAirport') ?? '',
    tripType: params.get('tripType') === 'ONE_WAY' ? 'ONE_WAY' : 'ROUND_TRIP',
    departureDate: params.get('departureDate') ?? defaults.departureDate,
    returnDate: params.get('returnDate') ?? defaults.returnDate,
    passengers: params.get('passengers') ?? defaults.passengers,
    cabinClass: (CABIN_CLASSES as readonly string[]).includes(cabin) ? cabin : '',
  };
  if (!params.get('departureAirport') || Object.keys(validateFlightTab(values)).length > 0) return { values, search: null };
  return {
    values,
    search: {
      departureAirport: values.departureAirport,
      tripType: values.tripType,
      departureDate: values.departureDate,
      ...(values.tripType === 'ROUND_TRIP' && { returnDate: values.returnDate }),
      passengers: Number(values.passengers),
      ...(values.cabinClass && { cabinClass: values.cabinClass }),
    },
  };
}
