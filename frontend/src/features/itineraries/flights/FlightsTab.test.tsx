import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiError, cities, countries, dayOf, json, mountWithProviders, page, tripWith } from '../testing';
import { FlightsTab } from './FlightsTab';

const router = { push: vi.fn(), replace: vi.fn() };
let query = '';
vi.mock('next/navigation', () => ({
  usePathname: () => '/itineraries/a1/flights',
  useRouter: () => router,
  useSearchParams: () => new URLSearchParams(query),
}));

const airports = page([{ iataCode: 'LHR', name: 'London Heathrow', city: { cityId: 'london', name: 'London' }, country: { code: 'GB', name: 'United Kingdom' } }]);
const flight = (id: string, from: string, to: string) => ({
  id,
  airline: { id: 'al1', name: 'Demo Air' },
  flightNumber: `DA${id}`,
  departureAirport: from,
  arrivalAirport: to,
  departureAt: '2026-12-20T08:00:00.000Z',
  arrivalAt: '2026-12-20T13:00:00.000Z',
  departureTimeZone: 'Europe/London',
  arrivalTimeZone: 'Africa/Cairo',
  currency: 'USD',
  cabins: [{ cabinClass: 'ECONOMY', priceCents: 20000, availableSeats: 9 }],
});
const answer = (extra: object) => ({
  tripType: 'ROUND_TRIP',
  departureAirport: 'LHR',
  destinationCityId: 'cairo',
  departureDate: '2026-12-20',
  returnDate: '2026-12-21',
  destinations: [
    { airport: { iataCode: 'CAI', name: 'Cairo International' }, results: { outbound: page([flight('1', 'LHR', 'CAI')]), return: page([flight('2', 'CAI', 'LHR')]) } },
    { airport: { iataCode: 'SPX', name: 'Sphinx International' }, results: { outbound: page([]), return: page([]) } },
  ],
  ...extra,
});

const fetchMock = vi.fn();
let trip: ReturnType<typeof tripWith>;
let flights: () => Response;
const searched = 'departureAirport=LHR&tripType=ROUND_TRIP&departureDate=2026-12-20&returnDate=2026-12-21&passengers=2';

beforeEach(() => {
  query = '';
  router.push.mockReset();
  trip = tripWith([dayOf('d1', 'cairo'), dayOf('d2', 'dubai')]);
  flights = () => json(answer({}));
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string) => {
    if (url.startsWith('/api/countries')) return Promise.resolve(json(countries));
    if (url.startsWith('/api/cities')) return Promise.resolve(json(cities));
    if (url.startsWith('/api/airports')) return Promise.resolve(json(airports));
    if (url.startsWith('/api/itineraries/a1/flights')) return Promise.resolve(flights());
    if (url === '/api/itineraries/a1') return Promise.resolve(json(trip));
    return Promise.resolve(apiError(404, 'Itinerary not found'));
  });
  vi.stubGlobal('fetch', fetchMock);
});

const searches = () => fetchMock.mock.calls.map(([url]) => String(url)).filter((url) => url.startsWith('/api/itineraries/a1/flights'));
const mount = () => mountWithProviders(<FlightsTab id="a1" />);

async function chooseAirport() {
  const picker = await screen.findByRole('combobox', { name: /Flying from/ });
  fireEvent.focus(picker);
  fireEvent.change(picker, { target: { value: 'Heathrow' } });
  fireEvent.mouseDown(await screen.findByRole('option', { name: /Heathrow/ }));
}

describe('FlightsTab (ITN-26)', () => {
  it('names the destination city and prefills the dates of the trip', async () => {
    mount();
    expect(await screen.findByText(/Flying to Cairo, the city of your first day\./)).toBeInTheDocument();
    expect(screen.getByLabelText(/Outbound date/)).toHaveValue('2026-12-20');
    expect(screen.getByLabelText(/Return date/)).toHaveValue('2026-12-21');
    expect(searches()).toHaveLength(0);
  });

  it('puts a round-trip search into the address', async () => {
    mount();
    await chooseAirport();
    await userEvent.click(screen.getByRole('button', { name: 'Find flights' }));
    expect(router.push).toHaveBeenCalledWith('/itineraries/a1/flights?departureAirport=LHR&tripType=ROUND_TRIP&departureDate=2026-12-20&returnDate=2026-12-21&passengers=1');
  });

  it('hides the return date for a one-way search', async () => {
    mount();
    await userEvent.selectOptions(await screen.findByLabelText('Trip type'), 'ONE_WAY');
    expect(screen.queryByLabelText(/Return date/)).not.toBeInTheDocument();
  });

  it('needs an airport before searching', async () => {
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Find flights' }));
    expect(screen.getByText('Choose the airport you fly from.')).toBeInTheDocument();
    expect(router.push).not.toHaveBeenCalled();
  });

  it('lists outbound and return flights for each airport of the city', async () => {
    query = searched;
    mount();
    const cairo = await screen.findByRole('region', { name: 'Cairo International (CAI)' });
    expect(within(cairo).getAllByRole('article')).toHaveLength(2);
    expect(within(cairo).getByRole('heading', { name: 'Outbound' })).toBeInTheDocument();
    expect(within(cairo).getByRole('heading', { name: 'Return' })).toBeInTheDocument();
    expect(cairo).toHaveTextContent('$400.00 for 2 passengers');
    expect(screen.getByRole('region', { name: 'Sphinx International (SPX)' })).toHaveTextContent('No flights found.');
    expect(searches()[0]).toBe(`/api/itineraries/a1/flights?${searched}&page=1&limit=10`);
  });

  it('shows a one-way answer as a single list', async () => {
    query = 'departureAirport=LHR&tripType=ONE_WAY&departureDate=2026-12-20&passengers=1';
    flights = () => json(answer({ tripType: 'ONE_WAY', returnDate: null, destinations: [{ airport: { iataCode: 'CAI', name: 'Cairo International' }, results: page([flight('1', 'LHR', 'CAI')]) }] }));
    mount();
    const cairo = await screen.findByRole('region', { name: 'Cairo International (CAI)' });
    expect(within(cairo).getAllByRole('article')).toHaveLength(1);
    expect(within(cairo).queryByRole('heading', { name: 'Return' })).not.toBeInTheDocument();
  });

  it("puts the backend's airport error on the airport box and shows other reasons in a banner", async () => {
    query = searched;
    flights = () => apiError(400, 'Validation failed', [{ field: 'departureAirport', message: 'CAI is the only airport of cairo' }]);
    mount();
    expect(await screen.findByText('CAI is the only airport of cairo')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: /Flying from/ })).toHaveAttribute('aria-invalid', 'true');
  });

  it('keeps the airport error when the same search is sent again, so the page never goes silent', async () => {
    query = searched;
    flights = () => apiError(400, 'Validation failed', [{ field: 'departureAirport', message: 'CAI is the only airport of cairo' }]);
    mount();
    await screen.findByText('CAI is the only airport of cairo');
    await userEvent.click(screen.getByRole('button', { name: 'Find flights' }));
    expect(screen.getByText('CAI is the only airport of cairo')).toBeInTheDocument();
  });

  it('offers Retry after a server failure', async () => {
    query = searched;
    flights = () => apiError(500, 'Boom');
    mount();
    const retry = await screen.findByRole('button', { name: 'Try again' });
    flights = () => json(answer({}));
    await userEvent.click(retry);
    expect(await screen.findByRole('region', { name: 'Cairo International (CAI)' })).toBeInTheDocument();
  });

  it('turns the pages of the results', async () => {
    query = searched;
    flights = () => json(answer({ destinations: [{ airport: { iataCode: 'CAI', name: 'Cairo International' }, results: { outbound: page([flight('1', 'LHR', 'CAI')], { total: 15, totalPages: 2 }), return: page([]) } }] }));
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Next page' }));
    await vi.waitFor(() => expect(searches().at(-1)).toContain('page=2'));
  });

  it('asks for a day first when the trip has none', async () => {
    trip = tripWith([]);
    mount();
    expect(await screen.findByText('Add a day first')).toBeInTheDocument();
    expect(searches()).toHaveLength(0);
  });

  it('marks Flights as the current tab beside the other sections', async () => {
    mount();
    const tabs = await screen.findByRole('navigation', { name: 'Itinerary sections' });
    expect(within(tabs).getByRole('link', { name: 'Flights' })).toHaveAttribute('aria-current', 'page');
    expect(within(tabs).getByRole('link', { name: 'Flights' })).toHaveAttribute('href', '/itineraries/a1/flights');
    expect(within(tabs).getAllByRole('link').map((link) => link.textContent)).toEqual(['Days', 'Hotels', 'Flights', 'Budget']);
  });

  it('links each flight to its details page with the party size, so it can be booked', async () => {
    query = searched;
    mount();
    expect(await screen.findByRole('link', { name: 'View details of Demo Air flight DA1' })).toHaveAttribute('href', '/flights/1?passengers=2');
    expect(screen.getByRole('link', { name: 'View details of Demo Air flight DA2' })).toHaveAttribute('href', '/flights/2?passengers=2');
  });

  it('says not found for a trip that is not mine', async () => {
    mountWithProviders(<FlightsTab id="other" />);
    expect(await screen.findByText('We couldn’t find that itinerary.')).toBeInTheDocument();
  });
});
