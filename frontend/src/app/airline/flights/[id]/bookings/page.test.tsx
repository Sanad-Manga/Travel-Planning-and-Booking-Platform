import { ApiError } from '@/lib/api';
import type { FlightRosterPage } from '@/features/airline/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  redirect: vi.fn((href: string) => {
    throw new Error(`NEXT_REDIRECT:${href}`);
  }),
  serverApi: vi.fn(),
}));

vi.mock('next/navigation', () => ({ redirect: mocks.redirect }));
vi.mock('@/lib/serverApi', () => ({ serverApi: mocks.serverApi }));

import FlightBookingsPage from './page';

const rosterPage: FlightRosterPage = { items: [], page: 1, limit: 10, total: 0, totalPages: 0 };

beforeEach(() => {
  mocks.redirect.mockClear();
  mocks.serverApi.mockReset().mockResolvedValue({ ok: true, data: rosterPage });
});

describe('/airline/flights/[id]/bookings (FLT-29)', () => {
  it('loads one page of bookings for the requested flight', async () => {
    const requestedPage: FlightRosterPage = { ...rosterPage, page: 2, total: 12, totalPages: 2 };
    mocks.serverApi.mockResolvedValueOnce({ ok: true, data: requestedPage });

    const route = await FlightBookingsPage({
      params: Promise.resolve({ id: 'flight/1' }),
      searchParams: Promise.resolve({ page: '2' }),
    });

    expect(mocks.serverApi).toHaveBeenCalledWith('/flights/flight%2F1/bookings?page=2&limit=10');
    expect(route.props.children.props).toMatchObject({
      flightId: 'flight/1',
      page: 2,
      initialData: requestedPage,
    });
  });

  it('defaults invalid page values to the first page', async () => {
    await FlightBookingsPage({
      params: Promise.resolve({ id: 'flight-1' }),
      searchParams: Promise.resolve({ page: '-2' }),
    });

    expect(mocks.serverApi).toHaveBeenCalledWith('/flights/flight-1/bookings?page=1&limit=10');
  });

  it('uses the client API when the server has no active session', async () => {
    mocks.serverApi.mockResolvedValueOnce({ ok: false, reason: 'unauthorized' });

    const route = await FlightBookingsPage({
      params: Promise.resolve({ id: 'flight-1' }),
      searchParams: Promise.resolve({}),
    });

    expect(route.props.children.props.initialData).toBeUndefined();
  });

  it('redirects an out-of-range page to the last available page', async () => {
    mocks.serverApi.mockResolvedValueOnce({
      ok: true,
      data: { ...rosterPage, page: 2, total: 12, totalPages: 2 },
    });

    await expect(FlightBookingsPage({
      params: Promise.resolve({ id: 'flight/1' }),
      searchParams: Promise.resolve({ page: '4' }),
    })).rejects.toThrow('NEXT_REDIRECT:/airline/flights/flight%2F1/bookings?page=2');
    expect(mocks.redirect).toHaveBeenCalledWith('/airline/flights/flight%2F1/bookings?page=2');
  });

  it('falls back to the client request after a server-side API error', async () => {
    mocks.serverApi.mockRejectedValueOnce(new ApiError(403, 'Forbidden'));

    const route = await FlightBookingsPage({
      params: Promise.resolve({ id: 'flight-1' }),
      searchParams: Promise.resolve({}),
    });

    expect(route.props.children.props.initialData).toBeUndefined();
  });
});