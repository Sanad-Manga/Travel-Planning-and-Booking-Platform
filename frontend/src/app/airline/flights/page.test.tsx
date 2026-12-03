import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { MyFlightsPage } from '@/features/airline/api';

const mocks = vi.hoisted(() => ({
  redirect: vi.fn((href: string) => {
    throw new Error(`NEXT_REDIRECT:${href}`);
  }),
  serverApi: vi.fn(),
}));

vi.mock('next/navigation', () => ({ redirect: mocks.redirect }));
vi.mock('@/lib/serverApi', () => ({ serverApi: mocks.serverApi }));

import MyFlightsPageRoute from './page';

const listPage: MyFlightsPage = { items: [], page: 1, limit: 10, total: 0, totalPages: 0 };

beforeEach(() => {
  mocks.redirect.mockClear();
  mocks.serverApi.mockReset().mockResolvedValue({ ok: true, data: listPage });
});

describe('/airline/flights (FLT-30)', () => {
  it('loads the selected page from the airline-scoped endpoint', async () => {
    const secondPage: MyFlightsPage = { items: [], page: 2, limit: 10, total: 15, totalPages: 2 };
    mocks.serverApi.mockResolvedValueOnce({ ok: true, data: secondPage });
    const route = await MyFlightsPageRoute({ searchParams: Promise.resolve({ page: '2' }) });

    expect(mocks.serverApi).toHaveBeenCalledWith('/flights/mine?page=2&limit=10');
    expect(route.props.children.props).toMatchObject({ page: 2, initialData: secondPage });
  });

  it('uses page one for invalid page query values', async () => {
    await MyFlightsPageRoute({ searchParams: Promise.resolve({ page: '-2' }) });

    expect(mocks.serverApi).toHaveBeenCalledWith('/flights/mine?page=1&limit=10');
  });

  it('leaves initial data undefined after a server-side 401 for client-side session refresh', async () => {
    mocks.serverApi.mockResolvedValueOnce({ ok: false, reason: 'unauthorized' });

    const route = await MyFlightsPageRoute({ searchParams: Promise.resolve({}) });

    expect(route.props.children.props).toMatchObject({ page: 1, initialData: undefined });
  });

  it('redirects an out-of-range page to the last available page', async () => {
    mocks.serverApi.mockResolvedValueOnce({
      ok: true,
      data: { items: [], page: 2, limit: 10, total: 12, totalPages: 2 },
    });

    await expect(
      MyFlightsPageRoute({ searchParams: Promise.resolve({ page: '4' }) }),
    ).rejects.toThrow('NEXT_REDIRECT:/airline/flights?page=2');
    expect(mocks.redirect).toHaveBeenCalledWith('/airline/flights?page=2');
  });
});
