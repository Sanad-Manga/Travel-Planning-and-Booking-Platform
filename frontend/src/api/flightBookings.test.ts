import { describe, expect, it, vi } from 'vitest';
import { findFlightBookingInPages, flightBookingETicketPath, flightBookingKey, flightBookingsListKey } from './flightBookings';

describe('flight booking API helpers', () => {
  it('builds list, detail and e-ticket paths with URL-safe ids and query values', () => {
    expect(flightBookingsListKey({ group: 'UPCOMING', page: 2, limit: 10 })).toBe(
      '/api/flight-bookings?group=UPCOMING&page=2&limit=10',
    );
    expect(flightBookingKey('booking/one')).toBe('/api/flight-bookings/booking%2Fone');
    expect(flightBookingETicketPath('booking/one')).toBe('/api/flight-bookings/booking%2Fone/e-ticket');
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
