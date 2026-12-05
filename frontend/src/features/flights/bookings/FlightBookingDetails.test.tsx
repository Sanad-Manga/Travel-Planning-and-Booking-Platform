import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api';
import { ConfirmProvider } from '@/components/ConfirmProvider';
import { FlightBookingDetails } from './FlightBookingDetails';
import {
  flightBookingCancellationPreview,
  flightBookingListItem,
  flightBookingSummary,
  flightBookingsPage,
} from './flightBookingTestData';

const useApiMock = vi.hoisted(() => vi.fn());
vi.mock('@/api/useApi', () => ({ useApi: (...args: unknown[]) => useApiMock(...args) }));

const mutate = vi.fn();

function mockConfirmedBookingApi(booking: typeof flightBookingSummary) {
  useApiMock.mockImplementation((key: unknown) => ({
    data: typeof key === 'string' && key.includes('/seat-map')
      ? { bookingId: booking.id, flightId: 'flight-1', cabinClass: 'ECONOMY', seats: [] }
      : booking,
    error: undefined,
    isLoading: false,
    isValidating: false,
    mutate,
  }));
}

beforeEach(() => {
  useApiMock.mockReset();
  mutate.mockReset();
  vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => (
    String(input).endsWith('/cancel')
      ? Response.json(flightBookingCancellationPreview, { status: 200 })
      : Response.json(flightBookingsPage([]), { status: 200 })
  )));
});

describe('FlightBookingDetails (FLT-23 / FLT-25)', () => {
  it('shows pending payment countdown and links to the flight checkout', () => {
    const pending = {
      ...flightBookingSummary,
      status: 'PENDING_PAYMENT' as const,
      holdExpiresAt: '2099-01-01T00:00:00.000Z',
      bookingReference: undefined,
    };
    useApiMock.mockReturnValue({
      data: pending,
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate,
    });

    render(<ConfirmProvider><FlightBookingDetails id="booking-1" initialBooking={pending} /></ConfirmProvider>);

    expect(screen.getByText('Awaiting payment')).toBeInTheDocument();
    expect(screen.getByRole('timer')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pay now' })).toHaveAttribute('href', '/checkout/flight/booking-1');
    expect(screen.queryByRole('button', { name: 'Download e-ticket (PDF)' })).not.toBeInTheDocument();
    const config = useApiMock.mock.calls[0]?.[1];
    expect(config?.refreshInterval).toBeTypeOf('function');
    expect((config?.refreshInterval as (latest: typeof pending) => number)(pending)).toBe(5000);
    expect(screen.getByText('$480.00')).toBeInTheDocument();
  });

  it('shows a confirmed reference and only then offers the e-ticket PDF', () => {
    mockConfirmedBookingApi(flightBookingSummary);

    render(<ConfirmProvider><FlightBookingDetails id="booking-1" initialBooking={flightBookingSummary} /></ConfirmProvider>);

    expect(screen.getByText('Your flight booking is confirmed')).toBeInTheDocument();
    expect(screen.getAllByText('FLT-9F2C41A7B3D84E60').length).toBeGreaterThan(0);
    expect(screen.getByRole('button', { name: 'Download e-ticket (PDF)' })).toBeEnabled();
    expect(screen.getByText('Amina Example')).toBeInTheDocument();
    expect(screen.getByText('Extra baggage')).toBeInTheDocument();
    expect(screen.getByText('$30.00')).toBeInTheDocument();
  });

  it('does not offer an e-ticket for a confirmed legacy booking without a reference', () => {
    const legacy = { ...flightBookingSummary, bookingReference: undefined };
    mockConfirmedBookingApi(legacy);

    render(<ConfirmProvider><FlightBookingDetails id="booking-1" initialBooking={legacy} /></ConfirmProvider>);

    expect(screen.queryByRole('button', { name: 'Download e-ticket (PDF)' })).not.toBeInTheDocument();
  });

  it('shows selected seats with the passenger and flight in booking details', () => {
    const booked = {
      ...flightBookingSummary,
      seatSelections: [{ flightId: 'flight-1', passengerIndex: 0, seat: '1A' }],
    };
    mockConfirmedBookingApi(booked);

    render(<ConfirmProvider><FlightBookingDetails id="booking-1" initialBooking={booked} /></ConfirmProvider>);

    expect(screen.getByText('Seat on ZT100: 1A')).toBeInTheDocument();
  });

  it('shows expired list data without offering payment', () => {
    const expired = { ...flightBookingListItem, status: 'EXPIRED' as const, bookingReference: undefined };
    useApiMock.mockReturnValue({
      data: undefined,
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate,
    });

    render(<ConfirmProvider><FlightBookingDetails id="booking-1" initialBooking={expired} /></ConfirmProvider>);

    expect(screen.getByText('Expired')).toBeInTheDocument();
    expect(screen.getByText('Payment window expired')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Pay now' })).not.toBeInTheDocument();
  });

  it('recovers the exact closed-booking status from the paginated owner list after a 409', async () => {
    const expired = { ...flightBookingListItem, status: 'EXPIRED' as const, bookingReference: undefined };
    useApiMock.mockReturnValue({
      data: undefined,
      error: new ApiError(409, 'Booking is closed'),
      isLoading: false,
      isValidating: false,
      mutate,
    });
    vi.stubGlobal('fetch', vi.fn(async () => Response.json({
      items: [expired],
      page: 1,
      limit: 50,
      total: 1,
      totalPages: 1,
    }, { status: 200 })));

    render(<ConfirmProvider><FlightBookingDetails id="booking-1" /></ConfirmProvider>);

    await waitFor(() => expect(screen.getByText('Payment window expired')).toBeInTheDocument());
    expect(screen.queryByRole('link', { name: 'Pay now' })).not.toBeInTheDocument();
  });

  it('refreshes the summary when requested from the pending hold countdown', () => {
    const expiredPending = {
      ...flightBookingSummary,
      status: 'PENDING_PAYMENT' as const,
      holdExpiresAt: '2000-01-01T00:00:00.000Z',
    };
    useApiMock.mockReturnValue({
      data: expiredPending,
      error: undefined,
      isLoading: false,
      isValidating: false,
      mutate,
    });

    render(<ConfirmProvider><FlightBookingDetails id="booking-1" initialBooking={expiredPending} /></ConfirmProvider>);
    mutate.mockClear();
    fireEvent.click(screen.getByRole('button', { name: 'Refresh status' }));

    expect(mutate).toHaveBeenCalledOnce();
  });
});
