import { beforeEach, describe, expect, it, vi } from 'vitest';
import { serverApi } from '@/lib/serverApi';
import { loadAirlineHome } from './server';

vi.mock('@/lib/serverApi', () => ({ serverApi: vi.fn() }));
const api = vi.mocked(serverApi);
beforeEach(() => api.mockReset());

describe('loadAirlineHome (FLT-01)', () => {
  it('gives no airline for someone who is not an airline moderator or has none', async () => {
    api.mockResolvedValueOnce({ ok: true, data: { role: 'USER' } } as never);
    expect(await loadAirlineHome()).toEqual({ airlineId: null });
    api.mockResolvedValueOnce({ ok: true, data: { role: 'AIRLINE_MODERATOR' } } as never);
    expect(await loadAirlineHome()).toEqual({ airlineId: null });
  });

  it('loads the airline and the flight counts per status', async () => {
    api.mockImplementation(async (path = '') => {
      if (path === '/auth/me') return { ok: true, data: { role: 'AIRLINE_MODERATOR', airlineId: 'a1' } } as never;
      if (path.startsWith('/airlines/a1')) return { ok: true, data: { id: 'a1', name: 'Misr Air', code: 'MS' } } as never;
      return { ok: true, data: { total: path.includes('SCHEDULED') ? 4 : 1 } } as never;
    });
    const home = await loadAirlineHome();
    expect(home.airline?.name).toBe('Misr Air');
    expect(home.counts).toEqual({ SCHEDULED: 4, DEPARTED: 1, CANCELLED: 1 });
  });

  it('keeps the airline but drops the counts when a count could not be read (expired session)', async () => {
    api.mockImplementation(async (path = '') => {
      if (path === '/auth/me') return { ok: true, data: { role: 'AIRLINE_MODERATOR', airlineId: 'a1' } } as never;
      if (path.startsWith('/airlines/a1')) return { ok: true, data: { id: 'a1', name: 'Misr Air', code: 'MS' } } as never;
      return { ok: false, reason: 'unauthorized' } as never;
    });
    const home = await loadAirlineHome();
    expect(home.airline?.code).toBe('MS');
    expect(home.counts).toBeUndefined();
  });
});
