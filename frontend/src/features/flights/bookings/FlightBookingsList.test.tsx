import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FlightBookingsList } from './FlightBookingsList';
import { flightBookingsPage } from './flightBookingTestData';

const useApi = vi.hoisted(() => vi.fn());
const router = vi.hoisted(() => ({ replace: vi.fn() }));
vi.mock('@/api/useApi', () => ({ useApi: (...args: unknown[]) => useApi(...args) }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));

beforeEach(() => {
  useApi.mockReset();
  router.replace.mockReset();
});

describe('FlightBookingsList (FLT-25)', () => {
  it('shows itinerary, booking summary and a details link for a booking', () => {
    useApi.mockReturnValue({ data: flightBookingsPage(), error: undefined, isLoading: false, mutate: vi.fn() });

    render(<FlightBookingsList group="UPCOMING" page={1} initialData={flightBookingsPage()} />);

    expect(screen.getByRole('heading', { level: 1, name: 'My flight bookings' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Flight booking groups' })).toHaveTextContent('UpcomingPastCancelled');
    expect(screen.getByText('CAI to JFK')).toBeInTheDocument();
    expect(screen.getByText('FLT-9F2C41A7B3D84E60')).toBeInTheDocument();
    expect(screen.getByText('1 adult')).toBeInTheDocument();
    expect(screen.getAllByText('Economy')).toHaveLength(2);
    expect(screen.getByText('$480.00')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View booking details for ZT100' })).toHaveAttribute(
      'href',
      '/bookings/flights/booking-1',
    );
    expect(screen.getByRole('link', { name: 'Upcoming' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByText(/14:30/)).toBeInTheDocument();
  });

  it.each([
    ['UPCOMING', 'No upcoming flight bookings'],
    ['PAST', 'No past flight bookings'],
    ['CANCELLED', 'No cancelled flight bookings'],
  ] as const)('shows a useful empty state for %s', (group, title) => {
    useApi.mockReturnValue({ data: flightBookingsPage([]), error: undefined, isLoading: false, mutate: vi.fn() });

    render(<FlightBookingsList group={group} page={1} initialData={flightBookingsPage([])} />);

    expect(screen.getByRole('status')).toHaveTextContent(title);
  });

  it('shows pagination links using the active group and neighboring pages', () => {
    const data = { ...flightBookingsPage(), total: 11, totalPages: 2 };
    useApi.mockReturnValue({ data, error: undefined, isLoading: false, mutate: vi.fn() });

    render(<FlightBookingsList group="PAST" page={1} initialData={data} />);

    expect(screen.getByRole('link', { name: 'Next page' })).toHaveAttribute('href', '/bookings/flights?group=PAST&page=2');
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Previous page' })).not.toBeInTheDocument();
  });

  it('returns to the last available page when the requested page is no longer valid', () => {
    useApi.mockReturnValue({ data: flightBookingsPage(), error: undefined, isLoading: false, mutate: vi.fn() });

    render(<FlightBookingsList group="UPCOMING" page={3} initialData={flightBookingsPage()} />);

    expect(router.replace).toHaveBeenCalledWith('/bookings/flights?group=UPCOMING');
  });
});
