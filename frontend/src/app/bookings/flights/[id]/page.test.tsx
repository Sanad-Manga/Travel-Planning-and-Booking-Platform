import { ApiError } from '@/lib/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flightBookingListItem, flightBookingSummary, flightBookingsPage } from '@/features/flights/bookings/flightBookingTestData';

const mocks = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  serverApi: vi.fn(),
}));

vi.mock('next/navigation', () => ({ notFound: mocks.notFound }));
vi.mock('@/lib/serverApi', () => ({ serverApi: mocks.serverApi }));

const { default: FlightBookingPage } = await import('./page');

beforeEach(() => {
  mocks.notFound.mockClear();
  mocks.serverApi.mockReset();
});

describe('/bookings/flights/[id]', () => {
  it('loads booking details on the server', async () => {
    mocks.serverApi.mockResolvedValue({ ok: true, data: flightBookingSummary });

    const page = await FlightBookingPage({ params: Promise.resolve({ id: 'booking-1' }) });

    expect(mocks.serverApi).toHaveBeenCalledWith('/api/flight-bookings/booking-1');
    expect(page.props.children.props.children.props).toMatchObject({
      id: 'booking-1',
      initialBooking: flightBookingSummary,
    });
  });

  it('finds an expired booking in the owner list when the detail endpoint returns 409', async () => {
    const expired = { ...flightBookingListItem, status: 'EXPIRED' as const, bookingReference: undefined };
    mocks.serverApi
      .mockRejectedValueOnce(new ApiError(409, 'Booking is closed'))
      .mockResolvedValueOnce({ ok: true, data: flightBookingsPage([expired]) });

    const page = await FlightBookingPage({ params: Promise.resolve({ id: 'booking-1' }) });

    expect(mocks.serverApi).toHaveBeenNthCalledWith(1, '/api/flight-bookings/booking-1');
    expect(mocks.serverApi).toHaveBeenNthCalledWith(2, '/api/flight-bookings?page=1&limit=50');
    expect(page.props.children.props.children.props.initialBooking).toEqual(expired);
  });

  it('searches additional owner-list pages before deciding a closed booking is missing', async () => {
    const expired = { ...flightBookingListItem, status: 'EXPIRED' as const, bookingReference: undefined };
    mocks.serverApi
      .mockRejectedValueOnce(new ApiError(409, 'Booking is closed'))
      .mockResolvedValueOnce({ ok: true, data: { ...flightBookingsPage([]), total: 51, totalPages: 2 } })
      .mockResolvedValueOnce({ ok: true, data: { ...flightBookingsPage([expired]), page: 2, limit: 50, total: 51, totalPages: 2 } });

    const page = await FlightBookingPage({ params: Promise.resolve({ id: 'booking-1' }) });

    expect(mocks.serverApi).toHaveBeenCalledTimes(3);
    expect(page.props.children.props.children.props.initialBooking).toEqual(expired);
  });

  it('uses the client fallback when the server session cannot read the closed booking list', async () => {
    mocks.serverApi
      .mockRejectedValueOnce(new ApiError(409, 'Booking is closed'))
      .mockResolvedValueOnce({ ok: false, reason: 'unauthorized' });

    const page = await FlightBookingPage({ params: Promise.resolve({ id: 'booking-1' }) });

    expect(page.props.children.props.children.props.initialBooking).toBeUndefined();
  });

  it('uses the client fallback when the detail read returns 401', async () => {
    mocks.serverApi.mockResolvedValue({ ok: false, reason: 'unauthorized' });

    const page = await FlightBookingPage({ params: Promise.resolve({ id: 'booking-1' }) });

    expect(page.props.children.props.children.props.initialBooking).toBeUndefined();
  });

  it('returns not found for an unknown or another traveler’s booking', async () => {
    mocks.serverApi.mockRejectedValue(new ApiError(404, 'Booking not found'));

    await expect(FlightBookingPage({ params: Promise.resolve({ id: 'missing' }) })).rejects.toThrow('NEXT_NOT_FOUND');
    expect(mocks.notFound).toHaveBeenCalledOnce();
  });
});
