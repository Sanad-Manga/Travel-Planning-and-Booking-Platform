import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import { HotelReservationsList } from './HotelReservationsList';

const fetchMock = vi.fn();
const json = (body: unknown, status = 200) => Response.json(body, { status });
const stay = {
  id: 'reservation-1',
  hotel: { name: 'Nile View Hotel', cityId: 'CAI' },
  checkIn: '2027-03-10',
  checkOut: '2027-03-13',
  nights: 3,
  rooms: [{ roomId: 'room-1', name: '101', type: 'Double', adults: 2, children: 1 }],
  guests: { adults: 2, children: 1 },
  totalCents: 25500,
  currency: 'USD',
  status: 'PENDING_PAYMENT',
  group: 'UPCOMING',
  holdExpiresAt: '2099-03-13T15:00:00.000Z',
};

function mount() {
  return render(
    <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>
      <HotelReservationsList />
    </SWRConfig>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('HotelReservationsList (HTL-20)', () => {
  it('shows reservation details, and offers payment and a countdown for pending holds', async () => {
    fetchMock.mockResolvedValue(json({ items: [stay], page: 1, limit: 10, total: 1, totalPages: 1 }));
    mount();

    expect(await screen.findByRole('heading', { name: 'Nile View Hotel' })).toBeInTheDocument();
    expect(screen.getByText('2027-03-10')).toBeInTheDocument();
    expect(screen.getByText('2 adults, 1 child')).toBeInTheDocument();
    expect(screen.getByText('$255.00')).toBeInTheDocument();
    expect(screen.getByRole('timer')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pay' })).toHaveAttribute('href', '/checkout/hotel/reservation-1');
    expect(screen.getByRole('link', { name: 'View reservation details' })).toHaveAttribute(
      'href',
      '/bookings/hotels/reservation-1',
    );
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('group=UPCOMING'))).toBe(true);
  });

  it('loads each reservation group and presents an actionable empty state', async () => {
    const user = userEvent.setup();
    fetchMock.mockImplementation(() => {
      return Promise.resolve(
        json({ items: [], page: 1, limit: 10, total: 0, totalPages: 0 }),
      );
    });
    mount();

    expect(await screen.findByText('No upcoming hotel reservations')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Past' }));

    expect(await screen.findByText('No past hotel reservations')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('group=PAST'))).toBe(true);
    expect(screen.getByRole('link', { name: 'Search hotels' })).toHaveAttribute('href', '/hotels');

    await user.click(screen.getByRole('button', { name: 'Cancelled' }));
    expect(await screen.findByText('No cancelled hotel reservations')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([url]) => String(url).includes('group=CANCELLED'))).toBe(true);
  });

  it('shows an error and retry action when reservations fail to load', async () => {
    const user = userEvent.setup();
    let attempts = 0;
    fetchMock.mockImplementation(() => {
      attempts += 1;
      return Promise.resolve(
        attempts === 1
          ? json({ statusCode: 500, message: 'Reservations are unavailable' }, 500)
          : json({ items: [], page: 1, limit: 10, total: 0, totalPages: 0 }),
      );
    });
    mount();

    expect(await screen.findByText('We couldn’t load your reservations')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('No upcoming hotel reservations')).toBeInTheDocument();
    expect(attempts).toBe(2);
  });
});
