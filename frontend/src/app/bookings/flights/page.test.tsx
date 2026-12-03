import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ serverApi: vi.fn(), redirect: vi.fn() }));
vi.mock('@/lib/serverApi', () => ({ serverApi: mocks.serverApi }));
vi.mock('next/navigation', () => ({ redirect: mocks.redirect }));

const { default: FlightBookingsPage } = await import('./page');

beforeEach(() => {
  mocks.serverApi.mockReset();
});

describe('/bookings/flights', () => {
  it('loads the selected group and page on the server', async () => {
    const data = { items: [], page: 2, limit: 10, total: 11, totalPages: 2 };
    mocks.serverApi.mockResolvedValue({ ok: true, data });

    const page = await FlightBookingsPage({
      searchParams: Promise.resolve({ group: 'PAST', page: '2' }),
    });

    expect(mocks.serverApi).toHaveBeenCalledWith('/api/flight-bookings?group=PAST&page=2&limit=10');
    expect(page.props.children.props.children.props).toMatchObject({
      group: 'PAST',
      page: 2,
      initialData: data,
    });
  });

  it('defaults invalid URL filters and lets the client refresh an expired server session', async () => {
    mocks.serverApi.mockResolvedValue({ ok: false, reason: 'unauthorized' });

    const page = await FlightBookingsPage({
      searchParams: Promise.resolve({ group: 'UNKNOWN', page: '9007199254740992' }),
    });

    expect(mocks.serverApi).toHaveBeenCalledWith('/api/flight-bookings?group=UPCOMING&page=1&limit=10');
    expect(page.props.children.props.children.props).toMatchObject({
      group: 'UPCOMING',
      page: 1,
      initialData: undefined,
    });
  });

  it('redirects an out-of-range page to the last available page', async () => {
    mocks.serverApi.mockResolvedValue({
      ok: true,
      data: { items: [], page: 4, limit: 10, total: 21, totalPages: 3 },
    });

    await FlightBookingsPage({ searchParams: Promise.resolve({ group: 'PAST', page: '4' }) });

    expect(mocks.redirect).toHaveBeenCalledWith('/bookings/flights?group=PAST&page=3');
  });
});
