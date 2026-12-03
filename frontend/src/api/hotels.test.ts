import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setUnauthorizedHandler } from '@/lib/api';
import {
  availableHotelRoomsKey,
  createHotel,
  createHotelBooking,
  getHotelReviews,
  hotelDetailsKey,
} from './hotels';

describe('hotel endpoint functions', () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => vi.unstubAllGlobals());

  it('builds encoded hotel keys with query parameters', () => {
    expect(hotelDetailsKey('hotel id')).toBe('/api/hotels/hotel%20id');
    expect(availableHotelRoomsKey('hotel-id', { checkIn: '2027-03-10', checkOut: '2027-03-13' }))
      .toBe('/api/hotels/hotel-id/rooms/available?checkIn=2027-03-10&checkOut=2027-03-13');
  });

  it('gets reviews through the shared cookie-aware API client', async () => {
    const response = { averageRating: 4.5, reviewCount: 1, reviews: { items: [], page: 1, limit: 10, total: 1, totalPages: 1 } };
    fetchMock.mockResolvedValue(new Response(JSON.stringify(response), { status: 200 }));

    await expect(getHotelReviews('hotel-id', { page: 1, limit: 10 })).resolves.toEqual(response);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/hotels/hotel-id/reviews?page=1&limit=10');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({ method: 'GET', credentials: 'include' });
  });

  it('creates a hotel booking with the selected rooms and occupant counts', async () => {
    const booking = { id: 'booking-id', hotelId: 'hotel-id', status: 'PENDING_PAYMENT' };
    const body = {
      checkIn: '2027-03-10',
      checkOut: '2027-03-13',
      rooms: [{ roomId: 'room-id', adults: 2, children: 1 }],
    };
    fetchMock.mockResolvedValue(new Response(JSON.stringify(booking), { status: 201 }));

    await expect(createHotelBooking(body)).resolves.toEqual(booking);
    expect(fetchMock.mock.calls[0][0]).toBe('/api/hotel-bookings');
    expect(fetchMock.mock.calls[0][1]).toMatchObject({
      method: 'POST',
      credentials: 'include',
      body: JSON.stringify(body),
    });
  });
});

describe('hotel creation', () => {
  const body = { name: 'Example Hotel', address: '1 Test Street', cityId: 'CAI', description: 'Near the river', starRating: 4 };

  afterEach(() => { vi.unstubAllGlobals(); setUnauthorizedHandler(null); });

  it('posts hotel creation with a seeded city ID', async () => {
    const result = { ...body, id: 'hotel-id', countryCode: 'EG' };
    const http = vi.fn().mockResolvedValue(Response.json(result, { status: 201 }));
    vi.stubGlobal('fetch', http);
    await expect(createHotel(body)).resolves.toEqual(result);
    expect(http).toHaveBeenCalledExactlyOnceWith('/api/hotels', expect.objectContaining({
      method: 'POST', credentials: 'include', body: JSON.stringify(body),
    }));
  });

  it('redirects without replaying an unauthorized hotel creation', async () => {
    const redirect = vi.fn();
    setUnauthorizedHandler(redirect);
    const http = vi.fn().mockResolvedValue(Response.json({}, { status: 401 }));
    vi.stubGlobal('fetch', http);
    await expect(createHotel(body)).rejects.toMatchObject({ status: 401 });
    expect(redirect).toHaveBeenCalledOnce();
    expect(http).toHaveBeenCalledTimes(1);
  });
});
