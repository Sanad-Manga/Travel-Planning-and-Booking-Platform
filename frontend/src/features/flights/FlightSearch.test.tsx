import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SWRConfig } from 'swr';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FlightSearchItem } from '@/api/flights';
import { swrDefaults } from '@/api/useApi';
import { FlightSearch } from './FlightSearch';

const nav = vi.hoisted(() => ({ replace: vi.fn(), search: '' }));

vi.mock('next/navigation', () => ({
  useRouter: () => ({ replace: nav.replace }),
  useSearchParams: () => new URLSearchParams(nav.search),
}));

const fetchMock = vi.fn();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const OUTBOUND_ID = '674a1b2c3d4e5f6a7b8c9d0e';
const RETURN_ID = '674a1b2c3d4e5f6a7b8c9d0f';
const ROUND_TRIP_SEARCH = 'departureAirport=CAI&arrivalAirport=JFK&departureDate=2026-12-01&returnDate=2026-12-08&passengers=2';

const outboundFlight: FlightSearchItem = {
  id: OUTBOUND_ID,
  flightNumber: 'MS985',
  airline: { id: 'a1', name: 'EgyptAir', code: 'MS' },
  departureAirport: 'CAI',
  arrivalAirport: 'JFK',
  departureAt: '2026-12-01T12:30:00.000Z',
  arrivalAt: '2026-12-02T00:45:00.000Z',
  departureLocal: '2026-12-01T14:30:00+02:00',
  arrivalLocal: '2026-12-01T19:45:00-05:00',
  departureTimeZone: 'Africa/Cairo',
  arrivalTimeZone: 'America/New_York',
  currency: 'USD',
  cabins: [
    { cabinClass: 'ECONOMY', priceCents: 45000, availableSeats: 12 },
    { cabinClass: 'BUSINESS', priceCents: 180000, availableSeats: 3 },
  ],
};

const returnFlight: FlightSearchItem = {
  ...outboundFlight,
  id: RETURN_ID,
  flightNumber: 'MS986',
  departureAirport: 'JFK',
  arrivalAirport: 'CAI',
  departureAt: '2026-12-08T18:00:00.000Z',
  arrivalAt: '2026-12-09T10:15:00.000Z',
  departureTimeZone: 'America/New_York',
  arrivalTimeZone: 'Africa/Cairo',
};

const page = (items: FlightSearchItem[]) => ({ items, page: 1, limit: 10, total: items.length, totalPages: 1 });

beforeEach(() => {
  nav.search = '';
  nav.replace.mockReset();
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string) =>
    Promise.resolve(
      url.startsWith('/api/airports')
        ? json({ items: [], page: 1, limit: 50, total: 0, totalPages: 0 })
        : json({ outbound: page([outboundFlight]), return: page([returnFlight]) }),
    ),
  );
  vi.stubGlobal('fetch', fetchMock);
});

function mount() {
  render(
    <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>
      <FlightSearch />
    </SWRConfig>,
  );
}

describe('FlightSearch URL sync (FLT-11, FLT-12, FLT-15)', () => {
  it('does not request anything until the address bar describes a complete search', () => {
    mount();
    expect(screen.getByText('Compare flights in one place')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).startsWith('/api/flights/search'))).toBe(false);
  });

  it('refreshes the results from a search URL, and writes the next search back to the URL', async () => {
    nav.search = 'departureAirport=CAI&arrivalAirport=JFK&departureDate=2026-12-01&passengers=2';
    mount();
    expect(await screen.findByRole('heading', { name: /JFK/ })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Search flights' }));

    expect(nav.replace).toHaveBeenCalledTimes(1);
    const [href, options] = nav.replace.mock.calls[0] as [string, { scroll: boolean }];
    expect(href.startsWith('/flights?')).toBe(true);
    const params = new URL(href, 'http://local').searchParams;
    expect(params.get('departureAirport')).toBe('CAI');
    expect(params.get('arrivalAirport')).toBe('JFK');
    expect(params.get('departureDate')).toBe('2026-12-01');
    expect(params.get('passengers')).toBe('2');
    expect(params.get('page')).toBe('1');
    expect(options).toEqual({ scroll: false });
  });

  it('writes a chosen outbound to the URL next to the search, so Back keeps it', async () => {
    nav.search = ROUND_TRIP_SEARCH;
    mount();

    await userEvent.click(await screen.findByRole('button', { name: 'Economy fare on MS985' }));

    expect(nav.replace).toHaveBeenCalledTimes(1);
    const [href, options] = nav.replace.mock.calls[0] as [string, { scroll: boolean }];
    const params = new URL(href, 'http://local').searchParams;
    expect(params.get('departureAirport')).toBe('CAI');
    expect(params.get('returnDate')).toBe('2026-12-08');
    expect(params.get('outboundId')).toBe(OUTBOUND_ID);
    expect(params.get('outboundCabin')).toBe('ECONOMY');
    expect(params.get('returnId')).toBeNull();
    expect(options).toEqual({ scroll: false });
  });

  it('restores both chosen legs from the URL and shows the trip summary', async () => {
    nav.search = `${ROUND_TRIP_SEARCH}&outboundId=${OUTBOUND_ID}&outboundCabin=ECONOMY&returnId=${RETURN_ID}&returnCabin=BUSINESS`;
    mount();

    expect(await screen.findByRole('heading', { name: 'Your trip' })).toBeInTheDocument();
    expect(screen.getByText('Outbound: EgyptAir MS985')).toBeInTheDocument();
    expect(screen.getByText('Return: EgyptAir MS986')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Continue to booking' })).toHaveAttribute(
      'href',
      `/flights/${OUTBOUND_ID}/book?cabinClass=ECONOMY&passengers=2&returnId=${RETURN_ID}&returnCabinClass=BUSINESS`,
    );
  });

  it('drops a selection that does not belong to the search in the URL', async () => {
    nav.search = `${ROUND_TRIP_SEARCH}&outboundId=not-a-flight&outboundCabin=ECONOMY`;
    mount();

    expect(await screen.findByRole('heading', { name: 'Step 1 · Outbound flights' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Step 2 · Return flights' })).not.toBeInTheDocument();
  });
});
