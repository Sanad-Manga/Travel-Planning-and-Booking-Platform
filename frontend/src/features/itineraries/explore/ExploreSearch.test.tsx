import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiError, cities, countries, json, mountWithProviders, page } from '../testing';
import { ExploreSearch } from './ExploreSearch';

const router = { push: vi.fn(), replace: vi.fn() };
let query = '';
vi.mock('next/navigation', () => ({
  usePathname: () => '/explore',
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(query),
}));

const row = { id: 'p1', authorId: 'u2', title: 'Nile week', countryCodes: ['EG'], startDate: '2026-12-20', dayCount: 7, updatedAt: '2026-11-20T10:00:00.000Z' };
const fetchMock = vi.fn();
let results: () => Response;

beforeEach(() => {
  query = '';
  router.push.mockReset();
  results = () => json(page([row]));
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string) => {
    if (url.startsWith('/api/countries')) return Promise.resolve(json(countries));
    if (url.startsWith('/api/cities')) return Promise.resolve(json(cities));
    return Promise.resolve(results());
  });
  vi.stubGlobal('fetch', fetchMock);
});

const searches = () => fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.startsWith('/api/itineraries/public/search'));

describe('ExploreSearch (ITN-21)', () => {
  it('lists public trips with a link, countries, length and start date', async () => {
    mountWithProviders(<ExploreSearch />);
    const link = await screen.findByRole('link', { name: 'Nile week' });
    expect(link).toHaveAttribute('href', '/explore/p1');
    const card = link.closest('li')!;
    expect(await within(card).findByText('Egypt')).toBeInTheDocument();
    expect(card).toHaveTextContent('7 days');
    expect(card).toHaveTextContent('20 Dec 2026');
    expect(searches()[0]).toBe('/api/itineraries/public/search?page=1&limit=10');
  });

  it('searches with the filters in the address', async () => {
    query = 'q=nile&countryCode=EG&minDays=2&maxDays=10';
    mountWithProviders(<ExploreSearch />);
    await screen.findByRole('link', { name: 'Nile week' });
    const sent = new URL(searches()[0], 'http://local').searchParams;
    expect(Object.fromEntries(sent)).toEqual({ q: 'nile', countryCode: 'EG', minDays: '2', maxDays: '10', page: '1', limit: '10' });
    expect(screen.getByLabelText('Keyword')).toHaveValue('nile');
  });

  it('puts what was typed into the address', async () => {
    mountWithProviders(<ExploreSearch />);
    await screen.findByRole('link', { name: 'Nile week' });
    await userEvent.type(screen.getByLabelText('Keyword'), 'desert');
    await userEvent.type(screen.getByLabelText('Most days'), '5');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(router.push).toHaveBeenCalledWith('/explore?q=desert&maxDays=5');
  });

  it('does not search with a wrong day range, and says why', async () => {
    mountWithProviders(<ExploreSearch />);
    await screen.findByRole('link', { name: 'Nile week' });
    await userEvent.type(screen.getByLabelText('Fewest days'), '9');
    await userEvent.type(screen.getByLabelText('Most days'), '3');
    await userEvent.click(screen.getByRole('button', { name: 'Search' }));
    expect(screen.getByText('Must not be below the fewest days.')).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('says when nothing matches and offers to clear the filters', async () => {
    query = 'q=zzz';
    results = () => json(page([]));
    mountWithProviders(<ExploreSearch />);
    expect(await screen.findByText('No itineraries match')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Clear filters' })).toHaveAttribute('href', '/explore');
  });

  it('says there is nothing public yet when there are no filters', async () => {
    results = () => json(page([]));
    mountWithProviders(<ExploreSearch />);
    expect(await screen.findByText('No public itineraries yet')).toBeInTheDocument();
  });

  it('offers Retry when the search fails', async () => {
    results = () => apiError(500, 'Boom');
    mountWithProviders(<ExploreSearch />);
    const retry = await screen.findByRole('button', { name: /retry|try again/i });
    results = () => json(page([row]));
    await userEvent.click(retry);
    expect(await screen.findByRole('link', { name: 'Nile week' })).toBeInTheDocument();
  });

  it('pages through the results', async () => {
    results = () => json(page([row], { total: 15, totalPages: 2 }));
    mountWithProviders(<ExploreSearch />);
    await screen.findByRole('link', { name: 'Nile week' });
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    await vi.waitFor(() => expect(searches().at(-1)).toContain('page=2'));
  });
});
