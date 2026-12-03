import { render, screen, within } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import type { FlightRosterBooking, FlightRosterPage } from '../api';
import { FlightBookings, flightBookingsPageHref } from './FlightBookings';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));

function booking(overrides: Partial<FlightRosterBooking> = {}): FlightRosterBooking {
  return {
    id: 'booking-1',
    bookingReference: 'FLT-AB12CD34EF56',
    status: 'CONFIRMED',
    cabinClass: 'ECONOMY',
    seats: 2,
    passengers: [
      { fullName: 'Sara Hassan', passengerType: 'ADULT' },
      { fullName: 'Omar Hassan', passengerType: 'CHILD' },
    ],
    cabinSeatsRemaining: 8,
    ...overrides,
  };
}

function page(items: FlightRosterBooking[], currentPage = 1, totalPages = items.length ? 1 : 0): FlightRosterPage {
  return { items, page: currentPage, limit: 10, total: items.length, totalPages };
}

function renderRoster(initialData?: FlightRosterPage, currentPage = 1) {
  return render(
    <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>
      <FlightBookings flightId="flight/1" page={currentPage} initialData={initialData} />
    </SWRConfig>,
  );
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
});

describe('FlightBookings (FLT-29)', () => {
  it('lists bookings, passenger names, cabin, seats, statuses, and remaining seats', () => {
    renderRoster(page([
      booking(),
      booking({
        id: 'booking-2',
        bookingReference: undefined,
        status: 'CANCELLED',
        cabinClass: 'BUSINESS',
        seats: 1,
        passengers: [{ fullName: 'Mona Adel', passengerType: 'ADULT' }],
        cabinSeatsRemaining: 3,
      }),
    ]));

    expect(screen.getByRole('heading', { level: 1, name: 'Flight bookings' })).toBeInTheDocument();
    expect(screen.getByText('FLT-AB12CD34EF56')).toBeInTheDocument();
    expect(screen.getByText('Legacy booking')).toBeInTheDocument();
    expect(screen.getByText('Sara Hassan')).toBeInTheDocument();
    expect(screen.getByText('Omar Hassan')).toBeInTheDocument();
    expect(screen.getByText('Mona Adel')).toBeInTheDocument();
    expect(screen.getByText('Confirmed')).toBeInTheDocument();
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
    const cabinSeats = within(screen.getByRole('region', { name: 'Seats remaining by cabin' }));
    expect(cabinSeats.getByText('Economy').parentElement).toHaveTextContent('Economy8');
    expect(cabinSeats.getByText('Business').parentElement).toHaveTextContent('Business3');
    expect(screen.getByRole('link', { name: 'Download passenger list as CSV' })).toHaveAttribute(
      'href',
      '/api/flights/flight%2F1/passengers/export',
    );
  });

  it('shows an empty state and keeps the CSV export available when no bookings exist', () => {
    renderRoster(page([]));

    expect(screen.getByRole('heading', { name: 'No bookings for this flight' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to my flights' })).toHaveAttribute('href', '/airline/flights');
    expect(screen.getByRole('link', { name: 'Download passenger list as CSV' })).toBeInTheDocument();
    expect(screen.queryByRole('list', { name: 'Flight bookings' })).not.toBeInTheDocument();
  });

  it('shows pagination and encodes the flight id in page links', () => {
    renderRoster(page([booking()], 2, 3), 2);

    expect(screen.getByRole('link', { name: 'Previous page' })).toHaveAttribute(
      'href',
      '/airline/flights/flight%2F1/bookings',
    );
    expect(screen.getByRole('link', { name: 'Next page' })).toHaveAttribute(
      'href',
      '/airline/flights/flight%2F1/bookings?page=3',
    );
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();
    expect(flightBookingsPageHref('flight/1', 1)).toBe('/airline/flights/flight%2F1/bookings');
  });

  it('explains when passenger names are missing from a historical booking', () => {
    renderRoster(page([booking({ passengers: [] })]));

    expect(screen.getByText('Passenger details are unavailable for this legacy booking.')).toBeInTheDocument();
  });
});