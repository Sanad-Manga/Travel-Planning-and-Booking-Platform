import { ApiError } from '@/lib/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import HotelBookingPage from './page';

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

describe('/hotels/[id]/book', () => {
  it('loads the hotel with the stay dates and requires a registered user', async () => {
    const hotel = { id: 'hotel-1', name: 'Nile View Hotel' };
    mocks.serverApi.mockResolvedValue({ ok: true, data: hotel });

    const page = await HotelBookingPage({
      params: Promise.resolve({ id: 'hotel-1' }),
      searchParams: Promise.resolve({ checkIn: '2027-03-10', checkOut: '2027-03-13' }),
    });
    const roleGuard = page.props.children;

    expect(mocks.serverApi).toHaveBeenCalledWith(
      '/api/hotels/hotel-1?checkIn=2027-03-10&checkOut=2027-03-13&page=1&limit=10',
    );
    expect(roleGuard.props.roles).toEqual(['USER']);
    expect(roleGuard.props.children.props).toMatchObject({
      id: 'hotel-1',
      checkIn: '2027-03-10',
      checkOut: '2027-03-13',
      initialHotel: hotel,
    });
  });

  it('does not request rooms when the stay dates are absent or invalid', async () => {
    mocks.serverApi.mockResolvedValue({ ok: true, data: { id: 'hotel-1' } });

    await HotelBookingPage({
      params: Promise.resolve({ id: 'hotel-1' }),
      searchParams: Promise.resolve({ checkIn: '2027-03-13', checkOut: '2027-03-10' }),
    });

    expect(mocks.serverApi).toHaveBeenCalledWith('/api/hotels/hotel-1');
  });

  it('uses the not-found route when the hotel does not exist', async () => {
    mocks.serverApi.mockRejectedValue(new ApiError(404, 'Hotel not found'));

    await expect(HotelBookingPage({
      params: Promise.resolve({ id: 'missing' }),
      searchParams: Promise.resolve({}),
    })).rejects.toThrow('NEXT_NOT_FOUND');
    expect(mocks.notFound).toHaveBeenCalledOnce();
  });
});
