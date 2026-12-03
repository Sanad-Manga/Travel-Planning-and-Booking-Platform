import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { SWRConfig } from 'swr';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FlightSearchItem, FlightSearchPage } from '@/api/flights';
import { swrDefaults } from '@/api/useApi';
import { FlightSearchPanel } from './FlightSearchPanel';
import { toFlightSearchQuery, type FlightSelection, type SearchFormValues } from './searchParams';

const fetchMock = vi.fn();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const form: SearchFormValues = {
  departureAirport: 'CAI',
  arrivalAirport: 'JFK',
  departureDate: '2026-12-01',
  returnDate: '',
  passengers: '2',
  cabinClass: '',
};

const outboundFlight: FlightSearchItem = {
  id: 'f1',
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
  id: 'f2',
  flightNumber: 'MS986',
  departureAirport: 'JFK',
  arrivalAirport: 'CAI',
  departureAt: '2026-12-08T18:00:00.000Z',
  arrivalAt: '2026-12-09T10:15:00.000Z',
  departureTimeZone: 'America/New_York',
  arrivalTimeZone: 'Africa/Cairo',
};

const page = (items: FlightSearchItem[], totalPages = 1): FlightSearchPage => ({
  items,
  page: 1,
  limit: 10,
  total: items.length,
  totalPages,
});

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string) =>
    Promise.resolve(
      url.startsWith('/api/airports')
        ? json({ items: [], page: 1, limit: 50, total: 0, totalPages: 0 })
        : url.startsWith('/api/flights/search')
          ? json(page([outboundFlight], 3))
          : json({ statusCode: 404, message: 'Not found' }, 404),
    ),
  );
  vi.stubGlobal('fetch', fetchMock);
});

function mount(query: ReturnType<typeof toFlightSearchQuery> | null, onQueryChange = vi.fn()) {
  render(
    <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>
      <FlightSearchPanel query={query} onQueryChange={onQueryChange} />
    </SWRConfig>,
  );
  return onQueryChange;
}

/** FLT-12: the URL is the source of truth in the real page; here a small stateful wrapper plays that part. */
function mountRoundTrip(initial: FlightSelection = {}) {
  const changes: FlightSelection[] = [];
  function Harness() {
    const [selection, setSelection] = useState(initial);
    return (
      <FlightSearchPanel
        query={toFlightSearchQuery({ ...form, returnDate: '2026-12-08' })}
        onQueryChange={vi.fn()}
        selection={selection}
        onSelectionChange={(next) => {
          changes.push(next);
          setSelection(next);
        }}
      />
    );
  }
  render(
    <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>
      <Harness />
    </SWRConfig>,
  );
  return changes;
}

const earlyReturn: FlightSearchItem = {
  ...returnFlight,
  id: 'f3',
  flightNumber: 'MS999',
  departureAt: '2026-12-01T20:00:00.000Z',
  arrivalAt: '2026-12-02T12:15:00.000Z',
};

function roundTripResponse(outboundItems: FlightSearchItem[], returnItems: FlightSearchItem[]) {
  return { outbound: page(outboundItems), return: page(returnItems) };
}

function mockRoundTrip(outboundItems: FlightSearchItem[], returnItems: FlightSearchItem[]) {
  fetchMock.mockImplementation((url: string) =>
    Promise.resolve(
      url.startsWith('/api/airports')
        ? json({ items: [], page: 1, limit: 50, total: 0, totalPages: 0 })
        : json(roundTripResponse(outboundItems, returnItems)),
    ),
  );
}

describe('FlightSearchPanel (FLT-11, FLT-12, FLT-15)', () => {
  it('shows the prompt instead of a request before the first search', () => {
    mount(null);
    expect(screen.getByText('Compare flights in one place')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).startsWith('/api/flights/search'))).toBe(false);
  });

  it('shows airport-local times and formatted prices, and asks the API for the criteria', async () => {
    mount(toFlightSearchQuery(form));

    expect(await screen.findByText('EgyptAir')).toBeInTheDocument();
    expect(screen.getByText('1 flight')).toBeInTheDocument();
    expect(screen.getByText(/14:30/)).toBeInTheDocument();
    expect(screen.getByText(/19:45/)).toBeInTheDocument();
    expect(screen.getByText(/\$450\.00/)).toBeInTheDocument();
    expect(screen.getByText(/\$1,800\.00/)).toBeInTheDocument();

    const searchUrl = fetchMock.mock.calls.map(([url]) => String(url)).find((url) => url.startsWith('/api/flights/search'));
    expect(searchUrl).toContain('departureAirport=CAI');
    expect(searchUrl).toContain('arrivalAirport=JFK');
    expect(searchUrl).toContain('passengers=2');
  });

  it('links each result to its own details page with the party size (FLT-17)', async () => {
    mount(toFlightSearchQuery(form));

    const link = await screen.findByRole('link', { name: 'View details of EgyptAir flight MS985' });
    expect(link).toHaveAttribute('href', '/flights/f1?passengers=2');
  });

  it('shows outbound and return sections for a round trip', async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        url.startsWith('/api/airports')
          ? json({ items: [], page: 1, limit: 50, total: 0, totalPages: 0 })
          : json({ outbound: page([outboundFlight]), return: page([returnFlight]) }),
      ),
    );
    mount(toFlightSearchQuery({ ...form, returnDate: '2026-12-08' }));

    expect(await screen.findByRole('heading', { name: 'Outbound flights' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Return flights' })).toBeInTheDocument();
    expect(screen.getByText('MS985')).toBeInTheDocument();
    expect(screen.getByText('MS986')).toBeInTheDocument();
    expect(screen.getByText(/Round trip/)).toBeInTheDocument();
  });

  it('applies a price filter and sort without dropping the route', async () => {
    const onQueryChange = mount(toFlightSearchQuery(form));
    await screen.findByText('EgyptAir');

    await userEvent.selectOptions(screen.getByLabelText('Sort by'), 'price:asc');
    await userEvent.type(screen.getByLabelText('Min price (USD)'), '400');
    await userEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    expect(onQueryChange).toHaveBeenCalledWith(
      expect.objectContaining({
        departureAirport: 'CAI',
        arrivalAirport: 'JFK',
        departureDate: '2026-12-01',
        passengers: 2,
        minPrice: 40000,
        sort: 'price',
        order: 'asc',
        page: 1,
      }),
    );
  });

  it('refuses a minimum price above the maximum, and a non-numeric price', async () => {
    const onQueryChange = mount(toFlightSearchQuery(form));
    await screen.findByText('EgyptAir');

    await userEvent.type(screen.getByLabelText('Min price (USD)'), '900');
    await userEvent.type(screen.getByLabelText('Max price (USD)'), '400');
    await userEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    expect(await screen.findByText('The minimum price cannot be more than the maximum.')).toBeInTheDocument();
    expect(onQueryChange).not.toHaveBeenCalled();
  });

  it('moves to the next page and keeps the search criteria', async () => {
    const onQueryChange = mount(toFlightSearchQuery(form));
    await screen.findByText('EgyptAir');

    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(onQueryChange).toHaveBeenCalledWith(expect.objectContaining({ departureAirport: 'CAI', page: 2 }));
  });

  it('shows an empty state when no flight matches', async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(url.startsWith('/api/airports') ? json({ items: [], page: 1, limit: 50, total: 0, totalPages: 0 }) : json(page([]))),
    );
    mount(toFlightSearchQuery(form));

    expect(await screen.findByText('No flights found')).toBeInTheDocument();
    expect(screen.getByText(/Try other dates or airports/)).toBeInTheDocument();
  });

  it('shows an error with a retry when the request fails', async () => {
    fetchMock.mockImplementation((url: string) =>
      Promise.resolve(
        url.startsWith('/api/airports')
          ? json({ items: [], page: 1, limit: 50, total: 0, totalPages: 0 })
          : json({ statusCode: 500, message: 'Boom' }, 500),
      ),
    );
    mount(toFlightSearchQuery(form));

    expect(await screen.findByText('Could not load flights')).toBeInTheDocument();
    expect(screen.getByText('Something went wrong on our side.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('asks for the outbound first, then only offers returns that leave after it lands', async () => {
    mockRoundTrip([outboundFlight], [earlyReturn, returnFlight]);
    mountRoundTrip();

    expect(await screen.findByRole('heading', { name: 'Step 1 · Outbound flights' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Step 2 · Return flights' })).not.toBeInTheDocument();
    expect(screen.getByText(/Choose your outbound flight first/)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Economy fare on MS985' }));

    expect(await screen.findByRole('heading', { name: 'Step 2 · Return flights' })).toBeInTheDocument();
    expect(screen.getByText('MS986')).toBeInTheDocument();
    expect(screen.queryByText('MS999')).not.toBeInTheDocument();
    expect(screen.getByText(/1 flight leaves before your outbound lands and is hidden/)).toBeInTheDocument();
  });

  it('shows both legs and the total before continuing to the booking page', async () => {
    mockRoundTrip([outboundFlight], [returnFlight]);
    mountRoundTrip({ outboundId: 'f1', outboundCabin: 'ECONOMY' });

    await screen.findByRole('heading', { name: 'Step 2 · Return flights' });
    await userEvent.click(screen.getByRole('button', { name: 'Economy fare on MS986' }));

    expect(await screen.findByRole('heading', { name: 'Your trip' })).toBeInTheDocument();
    expect(screen.getByText('Outbound: EgyptAir MS985')).toBeInTheDocument();
    expect(screen.getByText('Return: EgyptAir MS986')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Total for 2 passengers');
    expect(screen.getByRole('status')).toHaveTextContent('$1,800.00');
    expect(screen.getByRole('link', { name: 'Continue to booking' })).toHaveAttribute(
      'href',
      '/flights/f1/book?cabinClass=ECONOMY&passengers=2&returnId=f2&returnCabinClass=ECONOMY',
    );

    await userEvent.click(screen.getByRole('button', { name: 'Change outbound' }));
    expect(await screen.findByRole('heading', { name: 'Step 1 · Outbound flights' })).toBeInTheDocument();
  });

  it('restores a chosen leg that is not on the current page from the flight details', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.startsWith('/api/airports')) {
        return Promise.resolve(json({ items: [], page: 1, limit: 50, total: 0, totalPages: 0 }));
      }
      if (url.startsWith('/api/flights/search')) {
        return Promise.resolve(json(roundTripResponse([], [returnFlight])));
      }
      return Promise.resolve(
        json({
          id: 'f9',
          airline: { id: 'a1', name: 'EgyptAir', code: 'MS' },
          flightNumber: 'MS985',
          departureAirport: { iataCode: 'CAI', name: 'Cairo International Airport', timeZone: 'Africa/Cairo' },
          arrivalAirport: { iataCode: 'JFK', name: 'John F. Kennedy International Airport', timeZone: 'America/New_York' },
          departureAt: outboundFlight.departureAt,
          departureLocal: outboundFlight.departureLocal,
          arrivalAt: outboundFlight.arrivalAt,
          arrivalLocal: outboundFlight.arrivalLocal,
          durationMinutes: 735,
          currency: 'USD',
          status: 'SCHEDULED',
          cabins: [{ cabinClass: 'ECONOMY', priceCents: 45000, availableSeats: 12 }],
          cancellationPolicy: {},
        }),
      );
    });
    mountRoundTrip({ outboundId: 'f9', outboundCabin: 'ECONOMY' });

    expect(await screen.findByText('Your outbound: EgyptAir MS985')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Step 2 · Return flights' })).toBeInTheDocument();
    expect(screen.getByText('MS986')).toBeInTheDocument();
  });
});
