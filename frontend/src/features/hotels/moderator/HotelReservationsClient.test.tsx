import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HotelReservation, HotelReservationsPage } from '@/api/hotels';
import { swrDefaults } from '@/api/useApi';
import { formatMoney } from '@/lib/formatMoney';
import { HotelReservationsClient } from './HotelReservationsClient';

const state = vi.hoisted(() => ({
  auth: { user: null as null | { role: string; hotelId: string }, loading: false },
}));
const fetchMock = vi.fn();

vi.mock('@/components/AuthProvider', () => ({ useAuth: () => state.auth }));

function reservation(overrides: Partial<HotelReservation> = {}): HotelReservation {
  return {
    id: 'reservation-1',
    bookingReference: 'HTL-REFERENCE-1',
    guest: { userId: 'guest-1', name: 'Mona Adel' },
    checkIn: '2027-03-10',
    checkOut: '2027-03-13',
    totalCents: 25_500,
    currency: 'USD',
    status: 'CONFIRMED',
    ...overrides,
  };
}

function page(items: HotelReservation[], overrides: Partial<HotelReservationsPage> = {}): HotelReservationsPage {
  return { items, page: 1, limit: 10, total: items.length, totalPages: items.length ? 1 : 0, ...overrides };
}

function response(data: HotelReservationsPage, status = 200): Response {
  return new Response(JSON.stringify(data), { status });
}

function mount() {
  render(
    <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0, shouldRetryOnError: false }}>
      <HotelReservationsClient />
    </SWRConfig>,
  );
}

beforeEach(() => {
  state.auth = { user: { role: 'HOTEL_MODERATOR', hotelId: 'hotel-1' }, loading: false };
  fetchMock.mockReset().mockResolvedValue(response(page([reservation()])));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('HotelReservationsClient (HTL-22)', () => {
  it('shows guest, stay dates, reference, status, and formatted total', async () => {
    mount();

    expect(await screen.findByText('Mona Adel')).toBeInTheDocument();
    expect(screen.getByText('HTL-REFERENCE-1')).toBeInTheDocument();
    expect(within(screen.getByRole('table')).getByText('Confirmed')).toBeInTheDocument();
    expect(screen.getByText(formatMoney(25_500, 'USD'))).toBeInTheDocument();
    expect(screen.getByText('10 Mar 2027')).toBeInTheDocument();
    expect(screen.getByText('13 Mar 2027')).toBeInTheDocument();
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/hotels/hotel-1/reservations?page=1&limit=10');
  });

  it('requests the selected status from the API', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const requestUrl = new URL(String(input), 'http://localhost');
      const status = requestUrl.searchParams.get('status');
      return Promise.resolve(response(page([
        reservation({
          id: 'pending-1',
          bookingReference: null,
          status: status === 'PENDING_PAYMENT' ? 'PENDING_PAYMENT' : 'CONFIRMED',
        }),
      ])));
    });
    mount();

    await screen.findByText('Mona Adel');
    fireEvent.change(screen.getByLabelText('Reservation status'), { target: { value: 'PENDING_PAYMENT' } });

    expect(await screen.findByText('Pending payment')).toBeInTheDocument();
    await waitFor(() => expect(fetchMock.mock.calls.some(([input]) =>
      new URL(String(input), 'http://localhost').searchParams.get('status') === 'PENDING_PAYMENT',
    )).toBe(true));
  });

  it('shows the empty state when no reservations match', async () => {
    fetchMock.mockResolvedValue(response(page([])));
    mount();

    expect(await screen.findByText('No reservations found')).toBeInTheDocument();
  });

  it('paginates reservation results', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const requestUrl = new URL(String(input), 'http://localhost');
      const pageNumber = Number(requestUrl.searchParams.get('page'));
      return Promise.resolve(response(page(
        [reservation({ id: `reservation-${pageNumber}`, guest: { userId: 'guest', name: `Guest ${pageNumber}` } })],
        { page: pageNumber, total: 11, totalPages: 2 },
      )));
    });
    mount();

    expect(await screen.findByText('Guest 1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByText('Guest 2')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([input]) =>
      new URL(String(input), 'http://localhost').searchParams.get('page') === '2',
    )).toBe(true);
  });

  it('shows an error and retries the failed request', async () => {
    fetchMock
      .mockResolvedValueOnce(response({} as HotelReservationsPage, 503))
      .mockResolvedValueOnce(response(page([reservation()])));
    mount();

    expect(await screen.findByText('Something went wrong on our side.')).toBeInTheDocument();
    const retry = screen.getByRole('button', { name: 'Try again' });
    fireEvent.click(retry);

    expect(await screen.findByText('Mona Adel')).toBeInTheDocument();
  });

  it('associates a backend status validation error with the filter', async () => {
    fetchMock
      .mockResolvedValueOnce(response({} as HotelReservationsPage, 503))
      .mockResolvedValueOnce(new Response(JSON.stringify({
        statusCode: 400,
        message: 'Validation failed',
        details: [{ field: 'status', message: 'Choose a supported status.' }],
      }), { status: 400 }));
    mount();

    fireEvent.change(await screen.findByLabelText('Reservation status'), { target: { value: 'CONFIRMED' } });

    const filter = screen.getByLabelText('Reservation status');
    expect(await screen.findByText('Choose a supported status.')).toBeInTheDocument();
    expect(filter).toHaveAttribute('aria-invalid', 'true');
    expect(filter).toHaveAttribute('aria-describedby');
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });
});
