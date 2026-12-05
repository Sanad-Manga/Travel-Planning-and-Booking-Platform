import { render, screen } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HotelBookingDetails } from '@/api/hotelBookings';
import { swrDefaults } from '@/api/useApi';
import { ConfirmProvider } from '@/components/ConfirmProvider';
import { HotelReservationDetails } from './HotelReservationDetails';

const fetchMock = vi.fn();
const cancellationPreview = {
  bookingId: 'reservation-1',
  checkIn: '2027-03-10',
  checkInAt: '2027-03-10T15:00:00.000Z',
  daysBeforeCheckIn: 9.5,
  totalCents: 25500,
  currency: 'USD',
  refundCents: 12750,
  nonRefundableCents: 12750,
};
const confirmed: HotelBookingDetails = {
  id: 'reservation-1',
  hotelId: 'hotel-1',
  checkIn: '2027-03-10',
  checkOut: '2027-03-13',
  nights: 3,
  rooms: [{
    roomId: 'room-1',
    name: '101',
    type: 'Double',
    adults: 2,
    children: 1,
    maxOccupancy: 3,
    pricePerNightCents: 8500,
    totalCents: 25500,
  }],
  totalCents: 25500,
  currency: 'USD',
  status: 'CONFIRMED',
  holdExpiresAt: null,
  bookingReference: 'HTL-1A2B3C4D',
  hotel: {
    id: 'hotel-1',
    name: 'Nile View Hotel',
    address: '12 Corniche El Nil',
    cityId: 'CAI',
    checkInTime: '15:00',
    checkOutTime: '11:00',
  },
  guests: { adults: 2, children: 1 },
  group: 'UPCOMING',
  refund: null,
  createdAt: '2027-03-01T10:00:00.000Z',
  review: null,
};

function mount(initialBooking = confirmed) {
  return render(
    <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>
      <ConfirmProvider>
        <HotelReservationDetails id="reservation-1" initialBooking={initialBooking} />
      </ConfirmProvider>
    </SWRConfig>,
  );
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL) =>
    String(input).endsWith('/cancel-preview')
      ? Promise.resolve(Response.json(cancellationPreview))
      : Promise.resolve(Response.json(confirmed)),
  );
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('HotelReservationDetails (HTL-20 / HTL-17)', () => {
  it('renders server-provided stay, guest, room and payment details with the confirmation reference', async () => {
    mount();

    expect(screen.getAllByRole('heading', { name: 'Nile View Hotel' })).not.toHaveLength(0);
    expect(screen.getByText('12 Corniche El Nil')).toBeInTheDocument();
    expect(screen.getByText('2 adults · 1 child total')).toBeInTheDocument();
    expect(screen.getByText('Double room 101')).toBeInTheDocument();
    expect(screen.getByText('$85.00 per night')).toBeInTheDocument();
    expect(screen.getAllByText('$255.00')).not.toHaveLength(0);
    expect(await screen.findByText('HTL-1A2B3C4D')).toBeInTheDocument();
    expect(screen.getByText('Your confirmation is also available in your in-app notifications.')).toBeInTheDocument();
  });

  it('offers Pay and the hold countdown while payment is pending', async () => {
    const pending: HotelBookingDetails = {
      ...confirmed,
      status: 'PENDING_PAYMENT',
      bookingReference: null,
      holdExpiresAt: '2099-03-13T15:00:00.000Z',
    };
    fetchMock.mockResolvedValue(Response.json(pending));
    mount(pending);

    expect(await screen.findByText('Payment is pending')).toBeInTheDocument();
    expect(screen.getAllByRole('timer').length).toBeGreaterThan(0);
    expect(screen.getByRole('link', { name: 'Pay' })).toHaveAttribute('href', '/checkout/hotel/reservation-1');
  });

  it('does not offer payment when the backend says the pending reservation is no longer open', async () => {
    const pending: HotelBookingDetails = {
      ...confirmed,
      status: 'PENDING_PAYMENT',
      bookingReference: null,
      holdExpiresAt: '2020-03-13T15:00:00.000Z',
    };
    fetchMock.mockResolvedValue(
      Response.json({ statusCode: 409, message: 'Reservation expired' }, { status: 409 }),
    );
    mount(pending);

    expect(await screen.findByText('Reservation status is unavailable')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Pay' })).not.toBeInTheDocument();
  });

  it('shows the cancellation preview for a confirmed reservation', async () => {
    mount();

    expect(await screen.findByText(/Applied cancellation tier: 50% refund/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel reservation' })).toBeInTheDocument();
  });

  it('shows an actionable error if the server-loaded details are unavailable', async () => {
    fetchMock.mockResolvedValue(
      Response.json({ statusCode: 500, message: 'Reservation unavailable' }, { status: 500 }),
    );
    render(
      <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>
        <ConfirmProvider>
          <HotelReservationDetails id="missing" />
        </ConfirmProvider>
      </SWRConfig>,
    );

    expect(await screen.findByText('We couldn’t load this reservation')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to hotel reservations' })).toHaveAttribute(
      'href',
      '/bookings/hotels',
    );
  });
});
