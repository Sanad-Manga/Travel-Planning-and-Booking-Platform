import { describe, expect, it, vi } from 'vitest';
import {
  findFlightBookingInPages,
  flightBookingETicketPath,
  flightBookingKey,
  flightBookingSeatMapKey,
  flightBookingSeatSelectionKey,
  flightBookingsListKey,
  selectFlightBookingSeat,
} from './flightBookings';

const apiMock = vi.hoisted(() => vi.fn());
vi.mock('@/lib/api', () => ({ api: (...args: unknown[]) => apiMock(...args) }));

describe('flight booking API helpers', () => {
  it('builds flight booking paths with URL-safe ids and query values', () => {
    expect(flightBookingsListKey({ group: 'UPCOMING', page: 2, limit: 10 })).toBe(
      '/api/flight-bookings?group=UPCOMING&page=2&limit=10',
    );
    expect(flightBookingKey('booking/one')).toBe('/api/flight-bookings/booking%2Fone');
    expect(flightBookingETicketPath('booking/one')).toBe('/api/flight-bookings/booking%2Fone/e-ticket');
    expect(flightBookingSeatMapKey('booking/one', { flightId: 'flight /one' })).toBe(
      '/api/flight-bookings/booking%2Fone/seat-map?flightId=flight+%2Fone',
    );
    expect(flightBookingSeatSelectionKey('booking/one')).toBe('/api/flight-bookings/booking%2Fone/seat');
  });

  it('patches a seat selection using the generated request body', async () => {
    apiMock.mockResolvedValueOnce({
      bookingId: 'booking-1',
      seatSelections: [{ flightId: 'flight-1', passengerIndex: 1, seat: '4B' }],
    });

    await expect(selectFlightBookingSeat('booking-1', {
      seat: '4B',
      passengerIndex: 1,
      flightId: 'flight-1',
    })).resolves.toEqual({
      bookingId: 'booking-1',
      seatSelections: [{ flightId: 'flight-1', passengerIndex: 1, seat: '4B' }],
    });
    expect(apiMock).toHaveBeenCalledWith('/api/flight-bookings/booking-1/seat', {
      method: 'PATCH',
      body: { seat: '4B', passengerIndex: 1, flightId: 'flight-1' },
    });
  });

  it('searches only the pages reported by the paginated endpoint', async () => {
    const getPage = vi.fn(async (page: number) => ({
      items: page === 1 ? [{ id: 'first' }] : [{ id: 'target' }],
      totalPages: 2,
    }));

    await expect(findFlightBookingInPages('target', getPage)).resolves.toEqual({ id: 'target' });
    expect(getPage).toHaveBeenCalledTimes(2);
    expect(getPage).toHaveBeenNthCalledWith(1, 1);
    expect(getPage).toHaveBeenNthCalledWith(2, 2);
  });

  it('returns undefined when a closed booking is not in the owner’s list', async () => {
    const getPage = vi.fn(async () => ({ items: [{ id: 'other' }], totalPages: 1 }));

    await expect(findFlightBookingInPages('missing', getPage)).resolves.toBeUndefined();
    expect(getPage).toHaveBeenCalledTimes(1);
  });
});
