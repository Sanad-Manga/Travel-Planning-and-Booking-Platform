import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { cities, countries, dayOf, json, mountWithProviders, tripWith } from '@/features/itineraries/testing';
import { ApiError } from '@/lib/api';

const serverApi = vi.fn();
vi.mock('@/lib/serverApi', () => ({ serverApi: (...args: unknown[]) => serverApi(...args) }));
vi.mock('@/components/ToastProvider', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('next/navigation', () => ({ usePathname: () => '/itineraries/a1', useRouter: () => ({ push: vi.fn(), replace: vi.fn() }) }));
let user: { id: string; role: string } | null;
let checkingSession: boolean;
vi.mock('@/components/AuthProvider', () => ({ useAuth: () => ({ user, loading: checkingSession }) }));

const { default: ItineraryPage } = await import('./page');

const trip = tripWith([dayOf('d1', 'cairo', 'Pyramids')]);
const fetchMock = vi.fn();
const itineraryFetches = () => fetchMock.mock.calls.filter(([url]) => url === '/api/itineraries/a1');
const renderPage = async () => mountWithProviders(await ItineraryPage({ params: Promise.resolve({ id: 'a1' }) }));

beforeEach(() => {
  user = { id: 'u1', role: 'USER' };
  checkingSession = false;
  serverApi.mockReset();
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string) => {
    if (url.startsWith('/api/cities')) return Promise.resolve(json(cities));
    if (url.startsWith('/api/countries')) return Promise.resolve(json(countries));
    return Promise.resolve(json(url.endsWith('budget-summary') ? { platformCurrency: 'USD' } : trip));
  });
  vi.stubGlobal('fetch', fetchMock);
});

describe('/itineraries/[id] loads on the server (SCRUM-186)', () => {
  it('shows the itinerary loaded on the server at once, without waiting for the browser', async () => {
    serverApi.mockResolvedValue({ ok: true, data: trip });
    await renderPage();
    expect(screen.getByRole('heading', { level: 1, name: 'Two weeks in Egypt' })).toBeInTheDocument();
    expect(screen.getByText('Pyramids')).toBeInTheDocument();
    expect(serverApi).toHaveBeenCalledWith('/api/itineraries/a1');
  });

  it('falls back to the browser on a server 401', async () => {
    serverApi.mockResolvedValue({ ok: false, reason: 'unauthorized' });
    await renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Two weeks in Egypt' })).toBeInTheDocument();
    expect(itineraryFetches().length).toBeGreaterThan(0);
  });

  it('on that fallback, a role that is not a traveller is refused and nothing is fetched (GitHub #225)', async () => {
    user = { id: 'admin1', role: 'ADMIN' };
    serverApi.mockResolvedValue({ ok: false, reason: 'unauthorized' });
    await renderPage();
    expect(screen.getByText('You do not have access to this page.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([404, 400])('says not found when the server gets a %s', async (status) => {
    serverApi.mockRejectedValue(new ApiError(status, 'Itinerary not found'));
    await renderPage();
    expect(screen.getByText('We couldn’t find that itinerary.')).toBeInTheDocument();
  });

  it.each([new ApiError(500, 'Boom'), new TypeError('fetch failed')])('lets the browser try again when the server call fails (%s)', async (error) => {
    serverApi.mockRejectedValue(error);
    await renderPage();
    expect(await screen.findByRole('heading', { level: 1, name: 'Two weeks in Egypt' })).toBeInTheDocument();
  });

  it('drops a server-loaded copy once the browser learns the itinerary is gone', async () => {
    serverApi.mockResolvedValue({ ok: true, data: trip });
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(url === '/api/itineraries/a1' ? json({ statusCode: 404, message: 'Itinerary not found' }, 404) : json({ items: [], page: 1, limit: 50, total: 0, totalPages: 0 })),
    );
    await renderPage();
    expect(await screen.findByText('We couldn’t find that itinerary.')).toBeInTheDocument();
    expect(screen.queryByText('Pyramids')).toBeNull();
  });

  it('shows the server copy while the browser is still checking the session, so it is in the first HTML', async () => {
    user = null;
    checkingSession = true;
    serverApi.mockResolvedValue({ ok: true, data: trip });
    await renderPage();
    expect(screen.getByText('Pyramids')).toBeInTheDocument();
  });

  it('hides the server copy once the viewer is logged out', async () => {
    user = null;
    serverApi.mockResolvedValue({ ok: true, data: trip });
    await renderPage();
    expect(screen.queryByText('Pyramids')).toBeNull();
    expect(screen.getByText('Taking you to sign in')).toBeInTheDocument();
  });

  it("never shows one traveller's server copy to the next person in the same tab", async () => {
    user = { id: 'someone-else', role: 'USER' };
    serverApi.mockResolvedValue({ ok: true, data: trip });
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(url === '/api/itineraries/a1' ? json({ statusCode: 404, message: 'Itinerary not found' }, 404) : json({ items: [], page: 1, limit: 50, total: 0, totalPages: 0 })),
    );
    await renderPage();
    expect(screen.queryByText('Pyramids')).toBeNull();
    expect(await screen.findByText('We couldn’t find that itinerary.')).toBeInTheDocument();
  });

  it('does not swallow errors it does not understand', async () => {
    serverApi.mockRejectedValue(new Error('framework signal'));
    await expect(ItineraryPage({ params: Promise.resolve({ id: 'a1' }) })).rejects.toThrow('framework signal');
  });
});
