import { beforeEach, describe, expect, it, vi } from 'vitest';
import { loadModeratorHotelProfile } from './hotelModeratorServer';

const serverApi = vi.hoisted(() => vi.fn());

vi.mock('@/lib/serverApi', () => ({ serverApi }));

describe('loadModeratorHotelProfile', () => {
  beforeEach(() => serverApi.mockReset());

  it('loads the signed-in moderator hotel on the server', async () => {
    const profile = { id: 'hotel-1', name: 'Nile View Hotel' };
    serverApi
      .mockResolvedValueOnce({
        ok: true,
        data: { id: 'moderator-1', role: 'HOTEL_MODERATOR', hotelId: 'hotel-1' },
      })
      .mockResolvedValueOnce({ ok: true, data: profile });

    await expect(loadModeratorHotelProfile()).resolves.toEqual({ hotelId: 'hotel-1', profile });
    expect(serverApi).toHaveBeenNthCalledWith(1, '/auth/me');
    expect(serverApi).toHaveBeenNthCalledWith(2, '/hotels/hotel-1');
  });

  it('leaves unauthenticated and unlinked sessions for the client guard/fallback', async () => {
    serverApi.mockResolvedValueOnce({ ok: false, reason: 'unauthorized' });
    await expect(loadModeratorHotelProfile()).resolves.toEqual({ hotelId: null });
    expect(serverApi).toHaveBeenCalledOnce();
  });
});
