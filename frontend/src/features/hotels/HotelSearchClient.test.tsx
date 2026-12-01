import { fireEvent, render, screen } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import { HotelSearch } from './HotelSearchClient';
import { addDaysUtc, todayUtc } from './hotelSearch';

const nav = vi.hoisted(() => ({
  push: vi.fn(),
  replace: vi.fn(),
  params: new URLSearchParams(),
}));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ push: nav.push, replace: nav.replace }),
  usePathname: () => '/hotels',
  useSearchParams: () => nav.params,
}));

const page = (items: unknown[], overrides: Record<string, unknown> = {}) =>
  new Response(JSON.stringify({ items, page: 1, limit: 10, total: items.length, totalPages: 1, ...overrides }), {
    status: 200,
  });

const city = { cityId: 'cairo', name: 'Cairo', countryCode: 'EG' };
const hotel = {
  id: 'h1',
  name: 'Nile View Hotel',
  cityId: 'cairo',
  cityName: 'Cairo',
  countryCode: 'EG',
  countryName: 'Egypt',
  starRating: 4,
  freeRooms: 2,
  nights: 3,
  cheapestTotalCents: 48000,
  currency: 'USD',
};

const checkIn = addDaysUtc(todayUtc(), 10);
const checkOut = addDaysUtc(todayUtc(), 13);

function validParams(): URLSearchParams {
  return new URLSearchParams({ cityId: 'cairo', checkIn, checkOut, guests: '2', rooms: '1' });
}

function wrap(ui: React.ReactNode) {
  return render(<SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>{ui}</SWRConfig>);
}

describe('HotelSearch page wiring (HTL-11 / HTL-12)', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    nav.push.mockReset();
    nav.replace.mockReset();
    nav.params = new URLSearchParams();
    fetchMock.mockReset();
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/cities')) return Promise.resolve(page([city]));
      if (url.startsWith('/api/hotels/search')) return Promise.resolve(page([hotel]));
      return Promise.resolve(page([]));
    });
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows a starting point and asks for no hotels until a search exists', () => {
    wrap(<HotelSearch />);
    expect(screen.getByText('Start with a destination')).toBeInTheDocument();
    expect(fetchMock.mock.calls.every(([url]) => !url.startsWith('/api/hotels/search'))).toBe(true);
  });

  it('warns about an incomplete link without sending it to the backend', () => {
    nav.params = new URLSearchParams({ cityId: 'cairo', checkIn });
    wrap(<HotelSearch />);

    expect(screen.getByText('This hotel search link is incomplete')).toBeInTheDocument();
    expect(fetchMock.mock.calls.every(([url]) => !url.startsWith('/api/hotels/search'))).toBe(true);
  });

  it('loads the hotels the URL describes', async () => {
    nav.params = validParams();
    wrap(<HotelSearch />);

    expect(await screen.findByRole('heading', { name: 'Nile View Hotel' })).toBeInTheDocument();
    const searchCall = fetchMock.mock.calls.find(([url]) => url.startsWith('/api/hotels/search'));
    expect(searchCall?.[0]).toContain('cityId=cairo');
    expect(searchCall?.[0]).toContain('page=1');
    expect(searchCall?.[0]).toContain('limit=10');
  });

  it('replaces the URL when the sort changes, keeping the same search', async () => {
    nav.params = validParams();
    wrap(<HotelSearch />);
    await screen.findByRole('heading', { name: 'Nile View Hotel' });

    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'rating-desc' } });

    expect(nav.replace).toHaveBeenCalledWith(
      `/hotels?cityId=cairo&checkIn=${checkIn}&checkOut=${checkOut}&guests=2&rooms=1&sort=rating&order=desc`,
    );
    expect(nav.push).not.toHaveBeenCalled();
  });

  it('replaces the URL when the filters are applied, with the price in cents', async () => {
    nav.params = validParams();
    wrap(<HotelSearch />);
    await screen.findByRole('heading', { name: 'Nile View Hotel' });

    fireEvent.change(screen.getByLabelText('Minimum price per night'), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText('Minimum rating'), { target: { value: '4.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    expect(nav.replace).toHaveBeenCalledWith(
      `/hotels?cityId=cairo&checkIn=${checkIn}&checkOut=${checkOut}&guests=2&rooms=1&minPrice=5000&minRating=4.5`,
    );
  });

  it('pushes a new history entry when a new search is submitted', async () => {
    nav.params = validParams();
    wrap(<HotelSearch />);
    await screen.findByRole('heading', { name: 'Nile View Hotel' });

    fireEvent.change(screen.getByLabelText(/Guests/), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search hotels' }));

    expect(nav.push).toHaveBeenCalledWith(
      `/hotels?cityId=cairo&checkIn=${checkIn}&checkOut=${checkOut}&guests=3&rooms=1`,
    );
  });
});
