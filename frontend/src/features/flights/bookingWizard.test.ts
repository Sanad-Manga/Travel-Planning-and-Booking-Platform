import { describe, expect, it } from 'vitest';
import { ApiError } from '@/lib/api';
import {
  ageOnDate,
  baggageFeeCents,
  baggageLimits,
  buildBookingBody,
  emptyPassenger,
  emptyPassengers,
  estimatedTotalCents,
  isCalendarDate,
  isEmailNotVerified,
  localDepartureDate,
  passengerCounts,
  passengerTypeFor,
  segmentBaggage,
  segmentFareTotalCents,
  stepForErrors,
  toBookingPassengers,
  totalBagCount,
  validateBaggage,
  validatePassengerDetails,
  type PassengerDraft,
} from './bookingWizard';
import type { FlightDetails } from '@/api/flights';
import { MAX_PASSENGERS } from './searchParams';

const DEPARTURE = '2026-12-01';

function passenger(overrides: Partial<PassengerDraft> = {}): PassengerDraft {
  return {
    fullName: 'Amina Example',
    dateOfBirth: '1990-05-21',
    passportOrIdNumber: 'P1234567',
    bagWeights: [],
    ...overrides,
  };
}

const flight = (overrides: Partial<FlightDetails> = {}): FlightDetails => ({
  id: 'flight-1',
  airline: { id: 'airline-1', name: 'Test Air', code: 'ZT' },
  flightNumber: 'ZT100',
  departureAirport: { iataCode: 'CAI', name: 'Cairo', timeZone: 'Africa/Cairo' },
  arrivalAirport: { iataCode: 'JFK', name: 'New York', timeZone: 'America/New_York' },
  departureAt: '2026-12-01T12:30:00.000Z',
  departureLocal: '2026-12-01T14:30:00+02:00',
  arrivalAt: '2026-12-02T00:45:00.000Z',
  arrivalLocal: '2026-12-01T19:45:00-05:00',
  durationMinutes: 735,
  currency: 'USD',
  status: 'SCHEDULED',
  cabins: [
    { cabinClass: 'ECONOMY', priceCents: 45000, availableSeats: 10, baggageAllowance: { freeBags: 1, maxBagWeightKg: 23 } },
    { cabinClass: 'BUSINESS', priceCents: 120000, availableSeats: 4, baggageAllowance: { freeBags: 2, maxBagWeightKg: 32 } },
  ],
  baggagePolicy: { maxExtraBags: 2, extraBagPriceCents: 3000, currency: 'USD' },
  cancellationPolicy: { cancellationTiers: [] },
  ...overrides,
});

describe('flight booking wizard rules (FLT-19 / FLT-21 / FLT-22)', () => {
  it('reads the local departure date and validates real calendar dates', () => {
    expect(localDepartureDate('2026-12-01T14:30:00+02:00')).toBe('2026-12-01');
    expect(localDepartureDate('not-a-date')).toBe('');
    expect(isCalendarDate('2026-02-28')).toBe(true);
    expect(isCalendarDate('2026-02-30')).toBe(false);
    expect(isCalendarDate('01-12-2026')).toBe(false);
  });

  it('derives adult, child and infant from the age on the departure date', () => {
    expect(ageOnDate('2000-12-01', DEPARTURE)).toBe(26);
    expect(ageOnDate('2026-12-02', DEPARTURE)).toBeNull();
    expect(passengerTypeFor('2014-12-01', DEPARTURE)).toBe('ADULT');
    expect(passengerTypeFor('2014-12-02', DEPARTURE)).toBe('CHILD');
    expect(passengerTypeFor('2015-12-01', DEPARTURE)).toBe('CHILD');
    expect(passengerTypeFor('2024-12-01', DEPARTURE)).toBe('CHILD');
    expect(passengerTypeFor('2025-06-01', DEPARTURE)).toBe('INFANT');
    expect(passengerTypeFor('2026-12-02', DEPARTURE)).toBeNull();
  });

  it('counts each type and creates one blank form per traveller', () => {
    const drafts = [
      passenger({ dateOfBirth: '1990-01-01' }),
      passenger({ dateOfBirth: '2018-01-01' }),
      passenger({ dateOfBirth: '2025-06-01' }),
    ];
    expect(passengerCounts(drafts, DEPARTURE)).toEqual({ adults: 1, children: 1, infants: 1 });
    expect(emptyPassengers(2)).toHaveLength(2);
    expect(emptyPassengers(0)).toEqual([emptyPassenger()]);
  });

  it('never builds more forms than one booking can hold', () => {
    expect(emptyPassengers(MAX_PASSENGERS)).toHaveLength(MAX_PASSENGERS);
    expect(emptyPassengers(500)).toHaveLength(MAX_PASSENGERS);
  });

  it('requires a name, date of birth and passport/ID per passenger', () => {
    const errors = validatePassengerDetails([passenger({ fullName: ' ', dateOfBirth: '', passportOrIdNumber: '' })], DEPARTURE);
    expect(errors).toMatchObject({
      'passengers.0.fullName': 'Enter the passenger’s full name.',
      'passengers.0.dateOfBirth': 'Enter the date of birth.',
      'passengers.0.passportOrIdNumber': 'Enter the passport or ID number.',
    });
  });

  it('rejects a birth date after departure and enforces the adult and infant rules', () => {
    expect(validatePassengerDetails([passenger({ dateOfBirth: '2027-01-01' })], DEPARTURE)).toMatchObject({
      'passengers.0.dateOfBirth': 'Date of birth must be on or before the departure date.',
    });

    expect(validatePassengerDetails([passenger({ dateOfBirth: '2018-01-01' })], DEPARTURE).passengers).toMatch(
      /At least one passenger must be an adult/,
    );

    expect(
      validatePassengerDetails(
        [passenger({ dateOfBirth: '1990-01-01' }), passenger({ dateOfBirth: '2025-06-01' }), passenger({ dateOfBirth: '2025-07-01' })],
        DEPARTURE,
      ).passengers,
    ).toMatch(/Each infant must travel with an adult/);
  });

  it('accepts a complete group of travellers', () => {
    expect(
      validatePassengerDetails(
        [passenger({ dateOfBirth: '1990-01-01' }), passenger({ dateOfBirth: '2015-01-01' }), passenger({ dateOfBirth: '2025-06-01' })],
        DEPARTURE,
      ),
    ).toEqual({});
  });

  it('combines both segments into the strictest baggage limits and adds the fees', () => {
    const limits = baggageLimits([
      { policy: { maxExtraBags: 2, extraBagPriceCents: 3000, currency: 'USD' }, maxBagWeightKg: 23 },
      { policy: { maxExtraBags: 1, extraBagPriceCents: 2500, currency: 'USD' }, maxBagWeightKg: 32 },
    ]);
    expect(limits).toEqual({
      offered: true,
      maxExtraBags: 1,
      maxBagWeightKg: 23,
      pricePerBagCents: 5500,
      currency: 'USD',
    });
  });

  it('offers no extra bags when a segment has no policy or the airline sells none', () => {
    expect(baggageLimits([{ policy: null, maxBagWeightKg: 23 }]).offered).toBe(false);
    expect(
      baggageLimits([{ policy: { maxExtraBags: 0, extraBagPriceCents: 3000, currency: 'USD' }, maxBagWeightKg: 23 }]).offered,
    ).toBe(false);
    expect(baggageLimits([])).toMatchObject({ offered: false, maxExtraBags: 0, pricePerBagCents: 0 });
  });

  it('reads the baggage segment for the chosen cabin, or null for an unsold cabin', () => {
    expect(segmentBaggage(flight(), 'ECONOMY')).toEqual({
      policy: { maxExtraBags: 2, extraBagPriceCents: 3000, currency: 'USD' },
      maxBagWeightKg: 23,
    });
    expect(segmentBaggage(flight({ cabins: [] }), 'ECONOMY')).toBeNull();
  });

  it('validates each bag weight and the maximum number of bags', () => {
    const limits = baggageLimits([{ policy: { maxExtraBags: 2, extraBagPriceCents: 3000, currency: 'USD' }, maxBagWeightKg: 23 }]);
    const errors = validateBaggage(
      [
        passenger({ bagWeights: ['', '0', '24'] }),
        passenger({ bagWeights: ['20.123', '20.5'] }),
        passenger({ bagWeights: ['1', '2', '3'] }),
      ],
      limits,
    );

    expect(errors['passengers.0.extraBags.0.weightKg']).toMatch(/Enter the bag’s weight/);
    expect(errors['passengers.0.extraBags.1.weightKg']).toMatch(/greater than 0/);
    expect(errors['passengers.0.extraBags.2.weightKg']).toBe('Each bag may weigh at most 23 kg.');
    expect(errors['passengers.1.extraBags.0.weightKg']).toMatch(/at most 2 decimal places/);
    expect(errors['passengers.2.extraBags']).toBe('At most 2 extra bags per passenger on this trip.');
  });

  it('accepts weights inside the limits and computes the fee from every bag', () => {
    const limits = baggageLimits([{ policy: { maxExtraBags: 2, extraBagPriceCents: 3000, currency: 'USD' }, maxBagWeightKg: 23 }]);
    const drafts = [passenger({ bagWeights: ['20.5'] }), passenger({ bagWeights: ['10', '12.25'] })];
    expect(validateBaggage(drafts, limits)).toEqual({});
    expect(totalBagCount(drafts)).toBe(3);
    expect(baggageFeeCents(drafts, limits)).toBe(9000);
  });

  it('prices adults and children at the fare and infants at 10%, then adds baggage', () => {
    const counts = { adults: 1, children: 1, infants: 1 };
    expect(segmentFareTotalCents(45000, counts)).toBe(94500);
    expect(estimatedTotalCents([45000, 50000], counts, 6000)).toBe(94500 + 105000 + 6000);
    expect(estimatedTotalCents([45000], { adults: 1, children: 0, infants: 0 }, 0)).toBe(45000);
  });

  it('turns the drafts into the exact booking passengers, trimming text and omitting empty bags', () => {
    expect(
      toBookingPassengers([
        passenger({ fullName: '  Amina Example ', passportOrIdNumber: ' P1 ' }),
        passenger({ bagWeights: ['20.5'] }),
      ]),
    ).toEqual([
      { fullName: 'Amina Example', dateOfBirth: '1990-05-21', passportOrIdNumber: 'P1' },
      {
        fullName: 'Amina Example',
        dateOfBirth: '1990-05-21',
        passportOrIdNumber: 'P1234567',
        extraBags: [{ weightKg: 20.5 }],
      },
    ]);
  });

  it('builds a one-way body or a two-segment round trip', () => {
    const people = toBookingPassengers([passenger()]);
    expect(buildBookingBody({ outboundId: 'f1', cabinClass: 'ECONOMY' }, people)).toEqual({
      flightId: 'f1',
      cabinClass: 'ECONOMY',
      passengers: people,
    });
    expect(
      buildBookingBody({ outboundId: 'f1', cabinClass: 'ECONOMY', returnId: 'f2', returnCabinClass: 'BUSINESS' }, people),
    ).toEqual({
      segments: [
        { flightId: 'f1', cabinClass: 'ECONOMY' },
        { flightId: 'f2', cabinClass: 'BUSINESS' },
      ],
      passengers: people,
    });
  });

  it('recognises the unverified-email 403 and maps field errors to a step', () => {
    const unverified = new ApiError(403, 'Verify your email before booking', [
      { field: 'emailVerified', message: 'EMAIL_NOT_VERIFIED' },
    ]);
    expect(isEmailNotVerified(unverified)).toBe(true);
    expect(isEmailNotVerified(new ApiError(403, 'Forbidden'))).toBe(false);

    expect(stepForErrors({ 'passengers.0.fullName': 'x' })).toBe(1);
    expect(stepForErrors({ 'passengers.0.extraBags.0.weightKg': 'x' })).toBe(2);
    expect(stepForErrors({ segments: 'x' })).toBe(3);
    expect(stepForErrors({})).toBeNull();
  });
});
