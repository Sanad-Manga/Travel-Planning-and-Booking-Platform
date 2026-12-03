import type { BookingPassenger, CreateFlightBookingBody } from '@/api/flightBookings';
import type { FlightCabinClass, FlightDetails } from '@/api/flights';
import { ApiError } from '@/lib/api';
import { MAX_PASSENGERS } from './searchParams';

/**
 * FLT-19 / FLT-21 / FLT-22: the rules of the flight booking wizard, kept out of the component so they
 * can be tested on their own. The same rules the backend enforces are checked here first, so a
 * traveller sees the problem on the field instead of after a round trip.
 */

export const WIZARD_STEPS = ['Passenger details', 'Baggage', 'Summary'] as const;

/** The backend pays an infant INFANT_FARE_PERCENT of the adult/child fare (backend/src/common/constants.ts). */
export const INFANT_FARE_PERCENT = 10;

export type PassengerType = 'ADULT' | 'CHILD' | 'INFANT';

export interface PassengerCounts {
  adults: number;
  children: number;
  infants: number;
}

/** One traveller as the wizard holds them. Bag weights stay as typed until the booking is sent. */
export interface PassengerDraft {
  fullName: string;
  dateOfBirth: string;
  passportOrIdNumber: string;
  /** One entry per extra bag: the weight in kilograms exactly as typed. */
  bagWeights: string[];
}

/** Server and client messages by backend field name (`passengers.0.fullName`, …). */
export type WizardErrors = Record<string, string>;

export function emptyPassenger(): PassengerDraft {
  return { fullName: '', dateOfBirth: '', passportOrIdNumber: '', bagWeights: [] };
}

/** One blank passenger per traveller carried from the search; at least one and never more than a booking holds. */
export function emptyPassengers(count: number): PassengerDraft[] {
  const safe = Number.isSafeInteger(count) && count > 0 ? Math.min(count, MAX_PASSENGERS) : 1;
/** One blank passenger per traveller carried from the search; at least one, at most the DTO's 300. */
export function emptyPassengers(count: number): PassengerDraft[] {
  const safe = Number.isSafeInteger(count) && count > 0 ? Math.min(count, 300) : 1;
  return Array.from({ length: safe }, emptyPassenger);
}

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

/** A real YYYY-MM-DD calendar date (the backend's IsCalendarDate). */
export function isCalendarDate(text: string): boolean {
  if (!CALENDAR_DATE.test(text)) return false;
  const [year, month, day] = text.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** The local departure date (`departureLocal` starts with it) that decides every passenger's type. */
export function localDepartureDate(departureLocal: string | null | undefined): string {
  const text = (departureLocal ?? '').slice(0, 10);
  return isCalendarDate(text) ? text : '';
}

/** Age in whole years on a calendar date, or null when either date is invalid or the birth is later. */
export function ageOnDate(dateOfBirth: string, onDate: string): number | null {
  if (!isCalendarDate(dateOfBirth) || !isCalendarDate(onDate) || dateOfBirth > onDate) return null;
  const [birthYear, birthMonth, birthDay] = dateOfBirth.split('-').map(Number);
  const [year, month, day] = onDate.split('-').map(Number);
  return year - birthYear - (month < birthMonth || (month === birthMonth && day < birthDay) ? 1 : 0);
}

/** ADULT 12+, CHILD 2–11, INFANT under 2 — the same cut-offs as FlightBookingsService. */
export function passengerTypeFor(dateOfBirth: string, departureLocalDate: string): PassengerType | null {
  const age = ageOnDate(dateOfBirth, departureLocalDate);
  if (age === null) return null;
  if (age < 2) return 'INFANT';
  if (age < 12) return 'CHILD';
  return 'ADULT';
}

export function passengerTypeLabel(type: PassengerType | null): string {
  if (type === 'ADULT') return 'Adult (12 or older)';
  if (type === 'CHILD') return 'Child (2–11)';
  if (type === 'INFANT') return 'Infant (under 2)';
  return 'Fare type set from the date of birth';
}

/** Counts for valid dates only; an invalid date is reported on its own field first. */
export function passengerCounts(drafts: readonly PassengerDraft[], departureLocalDate: string): PassengerCounts {
  const counts: PassengerCounts = { adults: 0, children: 0, infants: 0 };
  for (const draft of drafts) {
    const type = passengerTypeFor(draft.dateOfBirth.trim(), departureLocalDate);
    if (type === 'ADULT') counts.adults += 1;
    else if (type === 'CHILD') counts.children += 1;
    else if (type === 'INFANT') counts.infants += 1;
  }
  return counts;
}

/**
 * Step 1: full name, date of birth and passport/ID per passenger, plus the two booking-wide rules
 * (at least one adult, no more infants than adults).
 */
export function validatePassengerDetails(drafts: readonly PassengerDraft[], departureLocalDateValue: string): WizardErrors {
  const errors: WizardErrors = {};
  const departure = localDepartureDate(departureLocalDateValue);
  let datesAreValid = true;

  drafts.forEach((draft, index) => {
    const base = `passengers.${index}`;
    const name = draft.fullName.trim();
    if (!name) errors[`${base}.fullName`] = 'Enter the passenger’s full name.';
    else if (name.length > 200) errors[`${base}.fullName`] = 'Full name must be at most 200 characters.';

    const birth = draft.dateOfBirth.trim();
    if (!birth) {
      errors[`${base}.dateOfBirth`] = 'Enter the date of birth.';
      datesAreValid = false;
    } else if (!isCalendarDate(birth)) {
      errors[`${base}.dateOfBirth`] = 'Enter a real calendar date.';
      datesAreValid = false;
    } else if (departure && birth > departure) {
      errors[`${base}.dateOfBirth`] = 'Date of birth must be on or before the departure date.';
      datesAreValid = false;
    }

    const passport = draft.passportOrIdNumber.trim();
    if (!passport) errors[`${base}.passportOrIdNumber`] = 'Enter the passport or ID number.';
    else if (passport.length > 50) errors[`${base}.passportOrIdNumber`] = 'Passport or ID number must be at most 50 characters.';
  });

  if (datesAreValid) {
    const counts = passengerCounts(drafts, departure);
    if (counts.adults === 0) {
      errors.passengers = 'At least one passenger must be an adult (12 or older) on the departure date.';
    } else if (counts.infants > counts.adults) {
      errors.passengers = 'Each infant must travel with an adult: add an adult or remove an infant.';
    }
  }

  return errors;
}

/** The airline extra-bag policy plus the cabin weight limit for one flight segment. */
export interface BaggageSegment {
  policy: FlightDetails['baggagePolicy'];
  maxBagWeightKg: number;
}

export interface BaggageLimits {
  /** True only when every segment sells extra bags. */
  offered: boolean;
  /** The strictest airline maximum across the trip. */
  maxExtraBags: number;
  /** The strictest cabin bag weight across the trip, in kilograms. */
  maxBagWeightKg: number;
  /** One extra bag for the whole trip (every segment charges for it). */
  pricePerBagCents: number;
  currency: string;
}

/** Combine the segments into the one set of limits the wizard can show. */
export function baggageLimits(segments: readonly BaggageSegment[]): BaggageLimits {
  if (segments.length === 0) {
    return { offered: false, maxExtraBags: 0, maxBagWeightKg: 0, pricePerBagCents: 0, currency: 'USD' };
  }

  const offered = segments.every((segment) => segment.policy !== null && segment.policy.maxExtraBags > 0);
  const maxExtraBags = offered
    ? Math.min(...segments.map((segment) => segment.policy?.maxExtraBags ?? 0))
    : 0;
  const weights = segments.map((segment) => segment.maxBagWeightKg).filter((kg) => Number.isFinite(kg) && kg > 0);
  const maxBagWeightKg = weights.length > 0 ? Math.min(...weights) : 0;
  const pricePerBagCents = segments.reduce((total, segment) => total + (segment.policy?.extraBagPriceCents ?? 0), 0);
  const currency = segments.find((segment) => segment.policy)?.policy?.currency ?? 'USD';

  return { offered, maxExtraBags, maxBagWeightKg, pricePerBagCents, currency };
}

/** The baggage segment for a flight and the chosen cabin, or null when that cabin is not on sale. */
export function segmentBaggage(flight: FlightDetails, cabinClass: FlightCabinClass): BaggageSegment | null {
  const cabin = flight.cabins.find((candidate) => candidate.cabinClass === cabinClass);
  if (!cabin) return null;
  return { policy: flight.baggagePolicy, maxBagWeightKg: cabin.baggageAllowance.maxBagWeightKg };
}

export function totalBagCount(drafts: readonly PassengerDraft[]): number {
  return drafts.reduce((total, draft) => total + draft.bagWeights.length, 0);
}

/** Step 2: each extra bag is weighed separately and may not exceed the strictest cabin limit. */
export function validateBaggage(drafts: readonly PassengerDraft[], limits: BaggageLimits): WizardErrors {
  const errors: WizardErrors = {};
  if (!limits.offered) return errors;

  drafts.forEach((draft, index) => {
    if (draft.bagWeights.length > limits.maxExtraBags) {
      errors[`passengers.${index}.extraBags`] =
        `At most ${limits.maxExtraBags} extra ${limits.maxExtraBags === 1 ? 'bag' : 'bags'} per passenger on this trip.`;
    }

    draft.bagWeights.forEach((weight, bagIndex) => {
      const field = `passengers.${index}.extraBags.${bagIndex}.weightKg`;
      const text = weight.trim();
      const kg = Number(text);
      if (!text) {
        errors[field] = 'Enter the bag’s weight.';
      } else if (!/^\d+(\.\d{1,2})?$/.test(text) || !Number.isFinite(kg) || kg <= 0) {
        errors[field] = 'Enter a weight greater than 0 kg, with at most 2 decimal places.';
      } else if (limits.maxBagWeightKg > 0 && kg > limits.maxBagWeightKg) {
        errors[field] = `Each bag may weigh at most ${limits.maxBagWeightKg} kg.`;
      }
    });
  });

  return errors;
}

export function baggageFeeCents(drafts: readonly PassengerDraft[], limits: BaggageLimits): number {
  return totalBagCount(drafts) * limits.pricePerBagCents;
}

/** One segment's fare: adults and children pay the cabin fare, infants pay a percentage of it. */
export function segmentFareTotalCents(farePerPassengerCents: number, counts: PassengerCounts): number {
  const seated = counts.adults + counts.children;
  const infantFare = Math.round((farePerPassengerCents * INFANT_FARE_PERCENT) / 100);
  return seated * farePerPassengerCents + counts.infants * infantFare;
}

/** Everything to pay: both segments' fares plus every passenger's extra bags. */
export function estimatedTotalCents(
  farePerPassengerCents: readonly number[],
  counts: PassengerCounts,
  baggageFeeCents: number,
): number {
  return (
    farePerPassengerCents.reduce((total, fare) => total + segmentFareTotalCents(fare, counts), 0) + baggageFeeCents
  );
}

/** The exact `passengers[]` body POST /api/flight-bookings expects. */
export function toBookingPassengers(drafts: readonly PassengerDraft[]): BookingPassenger[] {
  return drafts.map((draft) => ({
    fullName: draft.fullName.trim(),
    dateOfBirth: draft.dateOfBirth.trim(),
    passportOrIdNumber: draft.passportOrIdNumber.trim(),
    ...(draft.bagWeights.length > 0
      ? { extraBags: draft.bagWeights.map((weight) => ({ weightKg: Number(weight.trim()) })) }
      : {}),
  }));
}

export interface BookingSelection {
  outboundId: string;
  cabinClass: FlightCabinClass;
  returnId?: string;
  returnCabinClass?: FlightCabinClass;
}

/** One-way uses flightId/cabinClass; a round trip uses the two segments, outbound then return. */
export function buildBookingBody(
  selection: BookingSelection,
  passengers: readonly BookingPassenger[],
): CreateFlightBookingBody {
  if (selection.returnId && selection.returnCabinClass) {
    return {
      segments: [
        { flightId: selection.outboundId, cabinClass: selection.cabinClass },
        { flightId: selection.returnId, cabinClass: selection.returnCabinClass },
      ],
      passengers: [...passengers],
    };
  }
  return { flightId: selection.outboundId, cabinClass: selection.cabinClass, passengers: [...passengers] };
}

/** ACC-02: the backend's 403 that means "verify your email before booking". */
export function isEmailNotVerified(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.statusCode === 403 &&
    error.details.some((detail) => detail.field === 'emailVerified' && detail.message === 'EMAIL_NOT_VERIFIED')
  );
}

/** Which step a set of backend field errors belongs to (1 details, 2 baggage, 3 summary). */
export function stepForErrors(errors: WizardErrors): 1 | 2 | 3 | null {
  const fields = Object.keys(errors);
  if (fields.some((field) => field.includes('.extraBags'))) return 2;
  if (fields.some((field) => field.startsWith('passengers'))) return 1;
  return fields.length > 0 ? 3 : null;
}
