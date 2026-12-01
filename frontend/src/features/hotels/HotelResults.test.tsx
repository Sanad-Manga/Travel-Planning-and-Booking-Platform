import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import { HotelResults } from './HotelResults';
import { addDaysUtc, DEFAULT_HOTEL_SEARCH_FORM, formValuesToFilters, todayUtc } from './hotelSearch';

const filters = formValuesToFilters({
  ...DEFAULT_HOTEL_SEARCH_FORM,
  cityId: 'cairo',
  checkIn: addDaysUtc(todayUtc(), 10),
  checkOut: addDaysUtc(todayUtc(), 13),
  guests: '2',
});

const hotel = (id: string, name: string, starRating: number) => ({
  id,
  name,
  cityId: 'cairo',
  cityName: 'Cairo',
  countryCode: 'EG',
  countryName: 'Egypt',
  starRating,
  freeRooms: 3,
  nights: 3,
  cheapestTotalCents: 48000,
  currency: 'USD',
});

const resultPage = (items: unknown[], overrides: Record<string, unknown> = {}) =>
  new Response(
    JSON.stringify({ items, page: 1, limit: 10, total: items.length, totalPages: 1, ...overrides }),
    { status: 200 },
  );

function wrap(ui: React.ReactNode) {
  return render(<SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>{ui}</SWRConfig>);
}

describe('HotelResults (HTL-11 / HTL-12)', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows each hotel with its place, stars, nightly price and stay total', async () => {
    fetchMock.mockResolvedValue(resultPage([hotel('h1', 'Nile View Hotel', 4), hotel('h2', 'Desert Inn', 3)]));
    wrap(<HotelResults filters={filters} />);

    expect(await screen.findByRole('heading', { name: 'Nile View Hotel' })).toBeInTheDocument();
    expect(screen.getByText('2 hotels')).toBeInTheDocument();
    expect(screen.getAllByText('Cairo, Egypt')).toHaveLength(2);
    expect(screen.getByLabelText('4 out of 5 stars')).toBeInTheDocument();
    expect(screen.getAllByText('$160.00')).toHaveLength(2);
    expect(screen.getAllByText('$480.00')).toHaveLength(2);
    expect(screen.getAllByText('3 rooms free for these dates')).toHaveLength(2);
  });

  it('asks for a different search when nothing matches', async () => {
    fetchMock.mockResolvedValue(resultPage([]));
    wrap(<HotelResults filters={filters} />);

    expect(await screen.findByText('No hotels match this search')).toBeInTheDocument();
  });

  it('shows a friendly error with a retry when the search fails', async () => {
    fetchMock.mockResolvedValue(
      new Response(
        JSON.stringify({ statusCode: 429, error: 'Too Many Requests', message: 'Too many requests' }),
        { status: 429 },
      ),
    );
    wrap(<HotelResults filters={filters} />);

    expect(await screen.findByText('We couldn’t load the hotels')).toBeInTheDocument();
    expect(screen.getByText('Too many requests.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('asks the backend for the next page', async () => {
    fetchMock.mockImplementation((url: string) => {
      const page = Number(new URL(url, 'http://x').searchParams.get('page'));
      return Promise.resolve(resultPage([hotel(`h${page}`, `Hotel ${page}`, 4)], { page, total: 12, totalPages: 2 }));
    });
    wrap(<HotelResults filters={filters} />);

    await screen.findByRole('heading', { name: 'Hotel 1' });
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByRole('heading', { name: 'Hotel 2' })).toBeInTheDocument();
    await waitFor(() => expect(fetchMock.mock.calls.some(([url]) => url.includes('page=2'))).toBe(true));
  });
});
