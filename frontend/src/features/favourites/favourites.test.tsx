import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SWRConfig } from 'swr';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import type { Favourite } from './api';
import { FavouriteButton } from './FavouriteButton';
import { FavouritesList } from './FavouritesList';

const push = vi.fn();
const toastError = vi.fn();
let auth: { user: { id: string; mustChangePassword?: boolean } | null; loading: boolean };

vi.mock('next/navigation', () => ({ usePathname: () => '/hotels/h1', useRouter: () => ({ push }) }));
vi.mock('@/components/AuthProvider', () => ({ useAuth: () => auth }));
vi.mock('@/components/ToastProvider', () => ({ useToast: () => ({ success: vi.fn(), error: toastError }) }));

const fetchMock = vi.fn();
const json = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status });

const hotel: Favourite = { id: 'f1', type: 'HOTEL', itemId: 'h1', name: 'Nile View Hotel', available: true, addedAt: '2026-11-18T10:00:00.000Z' };
const trip: Favourite = { id: 'f2', type: 'ITINERARY', itemId: 'i1', name: 'Week in Rome', available: true, addedAt: '2026-11-17T10:00:00.000Z' };
const gone: Favourite = { id: 'f3', type: 'ITINERARY', itemId: 'i2', name: null, available: false, addedAt: '2026-11-16T10:00:00.000Z' };

let saved: Favourite[];

/** A small stand-in for the three favourites routes, paging as the backend does. */
function backend(url: string, init?: RequestInit): Promise<Response> {
  const method = init?.method ?? 'GET';
  if (method === 'GET' && url.startsWith('/api/favourites?')) {
    const query = new URL(url, 'http://test').searchParams;
    const page = Number(query.get('page'));
    const limit = Number(query.get('limit'));
    return Promise.resolve(
      json({ items: saved.slice((page - 1) * limit, page * limit), page, limit, total: saved.length, totalPages: Math.ceil(saved.length / limit) }),
    );
  }
  if (method === 'POST' && url === '/api/favourites') {
    const body = JSON.parse(String(init?.body)) as Pick<Favourite, 'type' | 'itemId'>;
    const added: Favourite = { ...hotel, ...body, id: 'new' };
    saved = [added, ...saved];
    return Promise.resolve(json(added, 201));
  }
  if (method === 'DELETE') {
    const id = url.split('/').pop();
    if (!saved.some((f) => f.id === id)) return Promise.resolve(json({ statusCode: 404, message: 'Favourite not found' }, 404));
    saved = saved.filter((f) => f.id !== id);
    return Promise.resolve(json(undefined, 204));
  }
  return Promise.resolve(json({ statusCode: 404, message: 'Not found' }, 404));
}

const calls = (method: string) => fetchMock.mock.calls.filter(([, init]) => (init?.method ?? 'GET') === method);

beforeEach(() => {
  auth = { user: { id: 'u1' }, loading: false };
  saved = [hotel, trip, gone];
  push.mockReset();
  toastError.mockReset();
  fetchMock.mockReset();
  fetchMock.mockImplementation(backend);
  vi.stubGlobal('fetch', fetchMock);
  window.history.replaceState(null, '', '/hotels/h1?checkIn=2026-12-20');
});

function mount(children: React.ReactNode) {
  return render(<SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>);
}

const heart = (name: string) => screen.getByRole('button', { name: `Favourite: ${name}` });
const settled = (name: string, pressed: boolean) =>
  waitFor(() => {
    expect(heart(name)).toHaveAttribute('aria-pressed', String(pressed));
    expect(heart(name)).toHaveAttribute('aria-busy', 'false');
  });

describe('FavouriteButton (BON-02)', () => {
  it('saves and removes, following what the server holds', async () => {
    saved = [];
    mount(<FavouriteButton type="HOTEL" itemId="h1" itemName="Nile View Hotel" />);
    await settled('Nile View Hotel', false);

    await userEvent.click(heart('Nile View Hotel'));
    await settled('Nile View Hotel', true);
    expect(JSON.parse(calls('POST')[0][1].body)).toEqual({ type: 'HOTEL', itemId: 'h1' });

    await userEvent.click(heart('Nile View Hotel'));
    await settled('Nile View Hotel', false);
    expect(calls('DELETE')[0][0]).toBe('/api/favourites/new');
  });

  it('starts pressed when the item is saved beyond the first 50', async () => {
    saved = [...Array.from({ length: 50 }, (_, n) => ({ ...trip, id: `x${n}`, itemId: `x${n}` })), hotel];
    mount(<FavouriteButton type="HOTEL" itemId="h1" itemName="Nile View Hotel" />);
    await settled('Nile View Hotel', true);
  });

  it('does not confuse a hotel with an itinerary that has the same id', async () => {
    mount(<FavouriteButton type="ITINERARY" itemId="h1" itemName="Trip" />);
    await settled('Trip', false);
  });

  it('sends a guest to log in and back to the same page, calling nothing', async () => {
    auth = { user: null, loading: false };
    mount(<FavouriteButton type="HOTEL" itemId="h1" itemName="Nile View Hotel" />);
    await userEvent.click(heart('Nile View Hotel'));
    expect(push).toHaveBeenCalledWith('/login?returnTo=%2Fhotels%2Fh1%3FcheckIn%3D2026-12-20');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('with a temporary password reads nothing and sends the press to change it', async () => {
    auth = { user: { id: 'u1', mustChangePassword: true }, loading: false };
    mount(<FavouriteButton type="HOTEL" itemId="h1" itemName="Nile View Hotel" />);
    await userEvent.click(heart('Nile View Hotel'));
    expect(push).toHaveBeenCalledWith('/change-password');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('says why when the saved list cannot be read, and recovers on a later press', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json({ statusCode: 500, message: 'Boom' }, 500)));
    mount(<FavouriteButton type="HOTEL" itemId="h1" itemName="Nile View Hotel" />);
    await settled('Nile View Hotel', false);
    await userEvent.click(heart('Nile View Hotel'));
    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
    fetchMock.mockImplementation(backend);
    await userEvent.click(heart('Nile View Hotel'));
    await settled('Nile View Hotel', true);
    expect(calls('POST')).toHaveLength(0);
  });

  it('treats removing an already removed favourite as done', async () => {
    mount(<FavouriteButton type="HOTEL" itemId="h1" itemName="Nile View Hotel" />);
    await settled('Nile View Hotel', true);
    saved = [];
    await userEvent.click(heart('Nile View Hotel'));
    await settled('Nile View Hotel', false);
    expect(toastError).not.toHaveBeenCalled();
  });

  it('stays unpressed and says why when saving fails', async () => {
    saved = [];
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      init?.method === 'POST' ? Promise.resolve(json({ statusCode: 404, message: 'Hotel not found' }, 404)) : backend(url, init),
    );
    mount(<FavouriteButton type="HOTEL" itemId="h1" itemName="Nile View Hotel" />);
    await settled('Nile View Hotel', false);
    await userEvent.click(heart('Nile View Hotel'));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith('Nile View Hotel is no longer available, so it was not saved.'));
    await settled('Nile View Hotel', false);
  });

  it('sends one request for a double click', async () => {
    saved = [];
    let release: () => void = () => undefined;
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      init?.method === 'POST'
        ? new Promise<Response>((resolve) => {
            release = () => void backend(url, init).then(resolve);
          })
        : backend(url, init),
    );
    mount(<FavouriteButton type="HOTEL" itemId="h1" itemName="Nile View Hotel" />);
    await settled('Nile View Hotel', false);
    await userEvent.dblClick(heart('Nile View Hotel'));
    release();
    await settled('Nile View Hotel', true);
    expect(calls('POST')).toHaveLength(1);
  });
});

describe('FavouritesList (BON-02)', () => {
  it('lists hotels and itineraries with their links, ten per page', async () => {
    mount(<FavouritesList />);
    expect(await screen.findByRole('link', { name: 'Nile View Hotel' })).toHaveAttribute('href', '/hotels/h1');
    expect(screen.getByRole('link', { name: 'Week in Rome' })).toHaveAttribute('href', '/explore/i1');
    expect(fetchMock.mock.calls.some(([url]) => url === '/api/favourites?limit=10&page=1' || url === '/api/favourites?page=1&limit=10')).toBe(true);
  });

  it('shows an unavailable item without a link, still removable', async () => {
    mount(<FavouritesList />);
    expect(await screen.findByText('Unavailable itinerary')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Unavailable itinerary' })).not.toBeInTheDocument();
    await settled('Unavailable itinerary', true);
    await userEvent.click(heart('Unavailable itinerary'));
    await waitFor(() => expect(screen.queryByText('Unavailable itinerary')).not.toBeInTheDocument());
    expect(calls('DELETE')[0][0]).toBe('/api/favourites/f3');
  });

  it('shows the empty state after the last favourite is removed', async () => {
    saved = [hotel];
    mount(<FavouritesList />);
    await screen.findByRole('link', { name: 'Nile View Hotel' });
    await settled('Nile View Hotel', true);
    await userEvent.click(heart('Nile View Hotel'));
    const title = await screen.findByText('No favourites yet');
    expect(title.closest('[role="status"]')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Explore public itineraries' })).toHaveAttribute('href', '/explore');
  });

  it('shows an error with Try again when the list cannot load', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(json({ statusCode: 500, message: 'Boom' }, 500)));
    mount(<FavouritesList />);
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
