import { ApiError } from '@/lib/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import HotelDetailsPage from './page';

const mocks = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  serverApi: vi.fn(),
}));

vi.mock('next/navigation', () => ({ notFound: mocks.notFound }));
vi.mock('@/lib/serverApi', () => ({ serverApi: mocks.serverApi }));

beforeEach(() => {
  mocks.notFound.mockClear();
  mocks.serverApi.mockReset();
});

describe('/hotels/[id]', () => {
  it('renders the page with date filters from the URL and the server-loaded hotel', async () => {
    const hotel = { id: 'hotel-1', name: 'Nile View Hotel' };
    mocks.serverApi.mockResolvedValue({ ok: true, data: hotel });

    const page = await HotelDetailsPage({
      params: Promise.resolve({ id: 'hotel-1' }),
      searchParams: Promise.resolve({ checkIn: '2027-03-10', checkOut: '2027-03-13' }),
    });

    expect(page.props).toMatchObject({
      id: 'hotel-1',
      checkIn: '2027-03-10',
      checkOut: '2027-03-13',
      initialHotel: hotel,
    });
    expect(mocks.serverApi).toHaveBeenCalledWith('/api/hotels/hotel-1?checkIn=2027-03-10&checkOut=2027-03-13&page=1&limit=10');
  });

  it('does not ask the server for rooms when the dates are missing or invalid', async () => {
    mocks.serverApi.mockResolvedValue({ ok: true, data: { id: 'hotel-1' } });

    const page = await HotelDetailsPage({
      params: Promise.resolve({ id: 'hotel-1' }),
      searchParams: Promise.resolve({ checkIn: '2027-03-13', checkOut: '2027-03-10' }),
    });

    expect(mocks.serverApi).toHaveBeenCalledWith('/api/hotels/hotel-1');
    expect(page.props).toMatchObject({ checkIn: '2027-03-13', checkOut: '2027-03-10' });
  });

  it('uses the not-found route when the public hotel endpoint returns 404', async () => {
    mocks.serverApi.mockRejectedValue(new ApiError(404, 'Hotel not found'));

    await expect(HotelDetailsPage({
      params: Promise.resolve({ id: 'missing' }),
      searchParams: Promise.resolve({}),
    })).rejects.toThrow('NEXT_NOT_FOUND');
    expect(mocks.notFound).toHaveBeenCalledOnce();
  });

  it('falls back to client loading when the server has no session', async () => {
    mocks.serverApi.mockResolvedValue({ ok: false, reason: 'unauthorized' });

    const page = await HotelDetailsPage({
      params: Promise.resolve({ id: 'hotel-1' }),
      searchParams: Promise.resolve({}),
    });

    expect(page.props).toMatchObject({ id: 'hotel-1', initialHotel: undefined });
    expect(mocks.notFound).not.toHaveBeenCalled();
  });

  it('falls back to client loading when the server request fails, so the client can offer Retry', async () => {
    mocks.serverApi.mockRejectedValue(new ApiError(500, 'Internal server error'));

    const page = await HotelDetailsPage({
      params: Promise.resolve({ id: 'hotel-1' }),
      searchParams: Promise.resolve({}),
    });

    expect(page.props).toMatchObject({ id: 'hotel-1', initialHotel: undefined });
    expect(mocks.notFound).not.toHaveBeenCalled();
  });

  it('rethrows unexpected errors so framework signals and bugs are not swallowed', async () => {
    const failure = new Error('Unexpected failure');
    mocks.serverApi.mockRejectedValue(failure);

    await expect(HotelDetailsPage({
      params: Promise.resolve({ id: 'hotel-1' }),
      searchParams: Promise.resolve({}),
    })).rejects.toBe(failure);
    expect(mocks.notFound).not.toHaveBeenCalled();
  });
});
