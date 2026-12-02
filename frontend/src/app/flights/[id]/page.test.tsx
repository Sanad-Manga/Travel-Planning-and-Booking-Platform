import { ApiError } from '@/lib/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FlightDetailsPage from './page';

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

describe('/flights/[id] (FLT-17)', () => {
  it('loads the flight on the server and carries the passenger count from the URL', async () => {
    const flight = { id: 'flight-1', flightNumber: 'ZT100' };
    mocks.serverApi.mockResolvedValue({ ok: true, data: flight });

    const page = await FlightDetailsPage({
      params: Promise.resolve({ id: 'flight-1' }),
      searchParams: Promise.resolve({ passengers: '2' }),
    });

    expect(mocks.serverApi).toHaveBeenCalledWith('/api/flights/flight-1');
    expect(page.props).toMatchObject({ id: 'flight-1', passengers: 2, initialFlight: flight });
  });

  it('uses one passenger when the URL has no usable count', async () => {
    mocks.serverApi.mockResolvedValue({ ok: true, data: { id: 'flight-1' } });

    const page = await FlightDetailsPage({
      params: Promise.resolve({ id: 'flight-1' }),
      searchParams: Promise.resolve({ passengers: '0' }),
    });

    expect(page.props).toMatchObject({ passengers: 1 });
  });

  it('uses the friendly not-found route when the public flight endpoint returns 404', async () => {
    mocks.serverApi.mockRejectedValue(new ApiError(404, 'Flight not found'));

    await expect(
      FlightDetailsPage({
        params: Promise.resolve({ id: 'missing' }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
    expect(mocks.notFound).toHaveBeenCalledOnce();
  });

  it('falls back to client loading when the server has no session, so a guest can still see the flight', async () => {
    mocks.serverApi.mockResolvedValue({ ok: false, reason: 'unauthorized' });

    const page = await FlightDetailsPage({
      params: Promise.resolve({ id: 'flight-1' }),
      searchParams: Promise.resolve({}),
    });

    expect(page.props).toMatchObject({ id: 'flight-1', initialFlight: undefined });
    expect(mocks.notFound).not.toHaveBeenCalled();
  });

  it('falls back to the client on a failed server call so it can offer Retry', async () => {
    mocks.serverApi.mockRejectedValue(new ApiError(500, 'Internal server error'));

    const page = await FlightDetailsPage({
      params: Promise.resolve({ id: 'flight-1' }),
      searchParams: Promise.resolve({}),
    });

    expect(page.props).toMatchObject({ id: 'flight-1', initialFlight: undefined });
    expect(mocks.notFound).not.toHaveBeenCalled();
  });

  it('rethrows unexpected errors so framework signals and bugs are not swallowed', async () => {
    const failure = new Error('Unexpected failure');
    mocks.serverApi.mockRejectedValue(failure);

    await expect(
      FlightDetailsPage({
        params: Promise.resolve({ id: 'flight-1' }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toBe(failure);
    expect(mocks.notFound).not.toHaveBeenCalled();
  });
});
