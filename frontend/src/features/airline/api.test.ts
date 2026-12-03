import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ api: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: mocks.api }));

import { listMyFlights, myFlightsKey } from './api';

beforeEach(() => mocks.api.mockReset());

describe('my flights API (FLT-30)', () => {
  it('builds a paginated list URL without filtering out any flight statuses', () => {
    expect(myFlightsKey({ page: 2, limit: 10 })).toBe('/api/flights/mine?page=2&limit=10');
  });

  it('uses the generated endpoint response type when requesting the list', async () => {
    const response = { items: [], page: 1, limit: 10, total: 0, totalPages: 0 };
    mocks.api.mockResolvedValue(response);

    await expect(listMyFlights({ page: 1, limit: 10 })).resolves.toEqual(response);
    expect(mocks.api).toHaveBeenCalledWith('/api/flights/mine?page=1&limit=10');
  });
});
