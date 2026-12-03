import type { PropsWithChildren } from 'react';
import { ApiError } from '@/lib/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import HotelReservationDetailsPage from './page';

const mocks = vi.hoisted(() => ({
  notFound: vi.fn(() => {
    throw new Error('NEXT_NOT_FOUND');
  }),
  serverApi: vi.fn(),
}));

vi.mock('next/navigation', () => ({ notFound: mocks.notFound }));
vi.mock('@/lib/serverApi', () => ({ serverApi: mocks.serverApi }));
vi.mock('@/components/RequireRole', () => ({
  RequireRole: ({ children }: PropsWithChildren) => children,
}));

beforeEach(() => {
  mocks.notFound.mockClear();
  mocks.serverApi.mockReset();
});

describe('/bookings/hotels/[id] (HTL-20)', () => {
  it('loads reservation details on the server and passes them into the page', async () => {
    const booking = { id: 'reservation-1', hotel: { name: 'Nile View Hotel' } };
    mocks.serverApi.mockResolvedValue({ ok: true, data: booking });

    const page = await HotelReservationDetailsPage({ params: Promise.resolve({ id: 'reservation-1' }) });

    expect(mocks.serverApi).toHaveBeenCalledWith('/api/hotel-bookings/reservation-1');
    expect(page.props.children.props).toMatchObject({ id: 'reservation-1', initialBooking: booking });
  });

  it('uses the not-found route when the reservation does not exist', async () => {
    mocks.serverApi.mockRejectedValue(new ApiError(404, 'Reservation not found'));

    await expect(
      HotelReservationDetailsPage({ params: Promise.resolve({ id: 'missing' }) }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
    expect(mocks.notFound).toHaveBeenCalledOnce();
  });
});
