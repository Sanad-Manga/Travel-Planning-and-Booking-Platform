import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FlightRosterBooking } from './api';
import { cabinSeatsRemaining } from './flightRoster';

const mocks = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: mocks.api }));

import {
  flightPassengerExportPath,
  flightRosterKey,
  listFlightRoster,
} from './api';

beforeEach(() => mocks.api.mockReset());

function booking(
  cabinClass: FlightRosterBooking['cabinClass'],
  cabinSeatsRemaining: number,
  id: string,
): FlightRosterBooking {
  return {
    id,
    bookingReference: `FLT-${id}`,
    status: 'CONFIRMED',
    cabinClass,
    seats: 1,
    passengers: [{ fullName: 'Passenger Example', passengerType: 'ADULT' }],
    cabinSeatsRemaining,
  };
}

describe('cabinSeatsRemaining', () => {
  it('shows one available-seat count for each cabin represented in the roster', () => {
    expect(cabinSeatsRemaining([
      booking('ECONOMY', 8, 'one'),
      booking('ECONOMY', 8, 'two'),
      booking('BUSINESS', 2, 'three'),
    ])).toEqual([
      { cabinClass: 'ECONOMY', seatsRemaining: 8 },
      { cabinClass: 'BUSINESS', seatsRemaining: 2 },
    ]);
  });

  it('returns no cabin counts for an empty roster', () => {
    expect(cabinSeatsRemaining([])).toEqual([]);
  });
});

describe('flight roster API helpers', () => {
  it('builds typed paginated list requests and encodes the flight id', async () => {
    const response = { items: [], page: 2, limit: 10, total: 14, totalPages: 2 };
    mocks.api.mockResolvedValue(response);

    expect(flightRosterKey('flight/1', { page: 2, limit: 10 })).toBe(
      '/api/flights/flight%2F1/bookings?page=2&limit=10',
    );
    await expect(listFlightRoster('flight/1', { page: 2, limit: 10 })).resolves.toEqual(response);
    expect(mocks.api).toHaveBeenCalledWith('/api/flights/flight%2F1/bookings?page=2&limit=10');
  });

  it('builds the same-origin CSV download path', () => {
    expect(flightPassengerExportPath('flight/1')).toBe(
      '/api/flights/flight%2F1/passengers/export',
    );
  });
});