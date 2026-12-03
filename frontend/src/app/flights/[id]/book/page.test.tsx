import { ApiError } from '@/lib/api';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import FlightBookingPage from './page';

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

/** The wizard element inside the page wrapper and the signed-in guard. */
function wizardProps(page: Awaited<ReturnType<typeof FlightBookingPage>>) {
  return (page.props.children as { props: { children: { props: Record<string, unknown> } } }).props.children.props;
}

describe('/flights/[id]/book (FLT-19 / FLT-21 / FLT-22)', () => {
  it('loads the flight on the server and carries the cabin and passenger count from the URL', async () => {
    const flight = { id: '674a1b2c3d4e5f6a7b8c9d01', flightNumber: 'ZT100' };
    mocks.serverApi.mockResolvedValue({ ok: true, data: flight });

    const page = await FlightBookingPage({
      params: Promise.resolve({ id: '674a1b2c3d4e5f6a7b8c9d01' }),
      searchParams: Promise.resolve({ cabinClass: 'ECONOMY', passengers: '2' }),
    });

    expect(mocks.serverApi).toHaveBeenCalledWith('/api/flights/674a1b2c3d4e5f6a7b8c9d01');
    expect(wizardProps(page)).toMatchObject({
      id: '674a1b2c3d4e5f6a7b8c9d01',
      cabinClass: 'ECONOMY',
      passengers: 2,
      initialFlight: flight,
    });
  });

  it('carries both legs of a round trip', async () => {
    mocks.serverApi.mockResolvedValue({ ok: true, data: { id: '674a1b2c3d4e5f6a7b8c9d01' } });

    const page = await FlightBookingPage({
      params: Promise.resolve({ id: '674a1b2c3d4e5f6a7b8c9d01' }),
      searchParams: Promise.resolve({
        cabinClass: 'economy',
        passengers: '1',
        returnId: '674a1b2c3d4e5f6a7b8c9d02',
        returnCabinClass: 'business',
      }),
    });

    expect(wizardProps(page)).toMatchObject({
      cabinClass: 'ECONOMY',
      returnId: '674a1b2c3d4e5f6a7b8c9d02',
      returnCabinClass: 'BUSINESS',
    });
  });

  it('ignores a half-filled round trip and an unknown cabin', async () => {
    mocks.serverApi.mockResolvedValue({ ok: true, data: { id: '674a1b2c3d4e5f6a7b8c9d01' } });

    const page = await FlightBookingPage({
      params: Promise.resolve({ id: '674a1b2c3d4e5f6a7b8c9d01' }),
      searchParams: Promise.resolve({ cabinClass: 'space', returnId: '674a1b2c3d4e5f6a7b8c9d02' }),
    });

    expect(wizardProps(page)).toMatchObject({
      cabinClass: null,
      returnId: undefined,
      returnCabinClass: null,
    });
  });

  it('uses the friendly not-found route when the public flight endpoint returns 404', async () => {
    mocks.serverApi.mockRejectedValue(new ApiError(404, 'Flight not found'));

    await expect(
      FlightBookingPage({
        params: Promise.resolve({ id: '674a1b2c3d4e5f6a7b8c9dff' }),
        searchParams: Promise.resolve({ cabinClass: 'ECONOMY' }),
      }),
    ).rejects.toThrow('NEXT_NOT_FOUND');
    expect(mocks.notFound).toHaveBeenCalledOnce();
  });

  it('falls back to client loading when the server has no session, so a guest can still be sent to sign in', async () => {
    mocks.serverApi.mockResolvedValue({ ok: false, reason: 'unauthorized' });

    const page = await FlightBookingPage({
      params: Promise.resolve({ id: '674a1b2c3d4e5f6a7b8c9d01' }),
      searchParams: Promise.resolve({}),
    });

    expect(wizardProps(page)).toMatchObject({ id: '674a1b2c3d4e5f6a7b8c9d01', initialFlight: undefined });
    expect(mocks.notFound).not.toHaveBeenCalled();
  });

  it('rethrows unexpected errors so framework signals and bugs are not swallowed', async () => {
    const failure = new Error('Unexpected failure');
    mocks.serverApi.mockRejectedValue(failure);

    await expect(
      FlightBookingPage({
        params: Promise.resolve({ id: '674a1b2c3d4e5f6a7b8c9d01' }),
        searchParams: Promise.resolve({}),
      }),
    ).rejects.toBe(failure);
    expect(mocks.notFound).not.toHaveBeenCalled();
  });
});
