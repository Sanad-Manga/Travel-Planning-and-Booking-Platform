import { describe, expect, it } from 'vitest';
import type { FlightDetails, FlightSearchItem } from '@/api/flights';
import {
  buildBookingHref,
  cabinOf,
  departsAfter,
  summaryFromDetails,
  summaryFromSearchItem,
  tripTotalCents,
} from './selection';

const searchItem: FlightSearchItem = {
  id: '674a1b2c3d4e5f6a7b8c9d0e',
  flightNumber: 'MS985',
  airline: { id: 'a1', name: 'EgyptAir', code: 'MS' },
  departureAirport: 'CAI',
  arrivalAirport: 'JFK',
  departureAt: '2026-12-01T12:30:00.000Z',
  arrivalAt: '2026-12-02T00:45:00.000Z',
  departureLocal: '2026-12-01T14:30:00+02:00',
  arrivalLocal: '2026-12-01T19:45:00-05:00',
  departureTimeZone: 'Africa/Cairo',
  arrivalTimeZone: 'America/New_York',
  currency: 'USD',
  cabins: [
    { cabinClass: 'ECONOMY', priceCents: 45000, availableSeats: 12 },
    { cabinClass: 'BUSINESS', priceCents: 180000, availableSeats: 3 },
  ],
};

const details: FlightDetails = {
  id: searchItem.id,
  airline: { id: 'a1', name: 'EgyptAir', code: 'MS' },
  flightNumber: 'MS985',
  departureAirport: { iataCode: 'CAI', name: 'Cairo International Airport', timeZone: 'Africa/Cairo' },
  arrivalAirport: { iataCode: 'JFK', name: 'John F. Kennedy International Airport', timeZone: 'America/New_York' },
  departureAt: searchItem.departureAt,
  departureLocal: searchItem.departureLocal,
  arrivalAt: searchItem.arrivalAt,
  arrivalLocal: searchItem.arrivalLocal,
  durationMinutes: 735,
  currency: 'USD',
  status: 'SCHEDULED',
  cabins: [
    {
      cabinClass: 'ECONOMY',
      priceCents: 45000,
      availableSeats: 12,
      baggageAllowance: { freeBags: 1, maxBagWeightKg: 23 },
    },
  ],
  baggagePolicy: null,
  cancellationPolicy: { tiers: [] } as unknown as FlightDetails['cancellationPolicy'],
};

describe('round-trip selection (FLT-12)', () => {
  it('normalises a search result and a details answer to the same summary', () => {
    expect(summaryFromSearchItem(searchItem)).toMatchObject({
      id: searchItem.id,
      airlineName: 'EgyptAir',
      departureAirport: 'CAI',
      arrivalAirport: 'JFK',
      departureTimeZone: 'Africa/Cairo',
      cabins: [
        { cabinClass: 'ECONOMY', priceCents: 45000, availableSeats: 12 },
        { cabinClass: 'BUSINESS', priceCents: 180000, availableSeats: 3 },
      ],
    });
    expect(summaryFromDetails(details)).toMatchObject({
      id: details.id,
      departureAirport: 'CAI',
      arrivalTimeZone: 'America/New_York',
      cabins: [{ cabinClass: 'ECONOMY', priceCents: 45000, availableSeats: 12 }],
    });
  });

  it('finds the chosen cabin and its price', () => {
    const summary = summaryFromSearchItem(searchItem);
    expect(cabinOf(summary, 'BUSINESS')).toMatchObject({ priceCents: 180000 });
    expect(cabinOf(summary, 'FIRST')).toBeNull();
    expect(cabinOf(null, 'ECONOMY')).toBeNull();
  });

  it('only offers a return that leaves after the outbound lands', () => {
    expect(departsAfter('2026-12-02T00:45:00.000Z', '2026-12-08T18:00:00.000Z')).toBe(true);
    expect(departsAfter('2026-12-02T00:45:00.000Z', '2026-12-01T20:00:00.000Z')).toBe(false);
    expect(departsAfter('2026-12-02T00:45:00.000Z', '2026-12-02T00:45:00.000Z')).toBe(false);
    expect(departsAfter('not-a-date', '2026-12-08T18:00:00.000Z')).toBe(false);
  });

  it('adds both legs for every traveller', () => {
    expect(tripTotalCents(45000, 52000, 2)).toBe(194000);
    expect(tripTotalCents(45000, null, 1)).toBe(45000);
  });

  it('sends both legs to the booking page, one booking with two segments', () => {
    expect(
      buildBookingHref(
        {
          outboundId: '674a1b2c3d4e5f6a7b8c9d0e',
          outboundCabin: 'ECONOMY',
          returnId: '674a1b2c3d4e5f6a7b8c9d0f',
          returnCabin: 'BUSINESS',
        },
        2,
      ),
    ).toBe(
      '/flights/674a1b2c3d4e5f6a7b8c9d0e/book?cabinClass=ECONOMY&passengers=2&returnId=674a1b2c3d4e5f6a7b8c9d0f&returnCabinClass=BUSINESS',
    );
    expect(buildBookingHref({ outboundId: '674a1b2c3d4e5f6a7b8c9d0e', outboundCabin: 'ECONOMY' }, 1)).toBe(
      '/flights/674a1b2c3d4e5f6a7b8c9d0e/book?cabinClass=ECONOMY&passengers=1',
    );
    expect(buildBookingHref({}, 1)).toBeNull();
    expect(buildBookingHref({ outboundId: '674a1b2c3d4e5f6a7b8c9d0e' }, 1)).toBeNull();
  });
});
