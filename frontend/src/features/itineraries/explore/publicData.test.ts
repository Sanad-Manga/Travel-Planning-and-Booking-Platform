import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiError, json, page } from '../testing';
import { loadPlaceNames, loadPublicItinerary } from './publicData';

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

describe('public data for the statically generated page (ITN-21)', () => {
  it('reads the itinerary without cookies and lets Next.js cache it for a minute', async () => {
    fetchMock.mockResolvedValue(json({ id: 'a1' }));
    await expect(loadPublicItinerary('a1')).resolves.toEqual({ id: 'a1' });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:3001/api/itineraries/public/a1');
    expect(init.next).toEqual({ revalidate: 60 });
    expect(JSON.stringify(init.headers).toLowerCase()).not.toContain('cookie');
  });

  it.each([404, 400])('answers null for a %s (private, hidden, unknown or a bad id)', async (status) => {
    fetchMock.mockResolvedValue(apiError(status, 'Itinerary not found'));
    await expect(loadPublicItinerary('nope')).resolves.toBeNull();
  });

  it('does not turn a server failure into "not found"', async () => {
    fetchMock.mockResolvedValue(apiError(500, 'Boom'));
    await expect(loadPublicItinerary('a1')).rejects.toMatchObject({ statusCode: 500 });
  });

  it('cannot be steered to another endpoint by the id in the address', async () => {
    fetchMock.mockResolvedValue(json({}));
    await loadPublicItinerary('../../auth/me?x=1');
    expect(fetchMock.mock.calls[0][0]).toBe('http://localhost:3001/api/itineraries/public/..%2F..%2Fauth%2Fme%3Fx%3D1');
  });

  it('looks up country and city names, reading every page of cities', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/api/countries')) return Promise.resolve(json(page([{ code: 'EG', name: 'Egypt' }])));
      const second = url.includes('page=2');
      return Promise.resolve(json(page([second ? { cityId: 'luxor', name: 'Luxor' } : { cityId: 'cairo', name: 'Cairo' }], { totalPages: 2 })));
    });
    const names = await loadPlaceNames(['EG']);
    expect([names.country('EG'), names.city('cairo'), names.city('luxor'), names.city('unknown')]).toEqual(['Egypt', 'Cairo', 'Luxor', 'unknown']);
  });

  it('falls back to codes and ids when the name lists cannot be read', async () => {
    fetchMock.mockResolvedValue(apiError(500, 'Boom'));
    const names = await loadPlaceNames(['EG']);
    expect([names.country('EG'), names.city('cairo')]).toEqual(['EG', 'cairo']);
  });
});
