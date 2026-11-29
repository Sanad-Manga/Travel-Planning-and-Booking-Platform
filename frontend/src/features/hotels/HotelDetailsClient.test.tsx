import type { PropsWithChildren } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import type { HotelDetails } from '@/api/hotels';
import { HotelDetailsClient } from './HotelDetailsClient';

const mocks = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));
vi.mock('next/image', () => ({
  default: (props: { alt: string }) => <span role="img" aria-label={props.alt} />,
}));

const hotel: HotelDetails = {
  id: 'hotel-1',
  name: 'Nile View Hotel',
  address: '12 Corniche El Nil',
  cityId: 'CAI',
  countryCode: 'EG',
  description: 'A quiet stay beside the river.',
  photos: [{ id: 'photo-1', url: '/uploads/hotel.jpg' }],
  starRating: 4,
  amenities: ['wifi', 'rooftop_pool'],
  policies: {
    hotelId: 'hotel-1',
    checkInTime: '14:00',
    checkOutTime: '11:00',
    cancellationTiers: [{ daysBeforeThreshold: 7, refundPercent: 50 }],
  },
  averageRating: 4.5,
  reviewCount: 1,
  reviews: [],
  rooms: null,
};

const reviewResponse = {
  averageRating: 4.5,
  reviewCount: 1,
  reviews: {
    items: [{
      id: 'review-1',
      rating: 5,
      comment: 'A lovely stay.',
      authorName: 'Sara A.',
      createdAt: '2027-03-01T10:00:00.000Z',
      reply: 'Thank you for staying with us!',
      repliedAt: '2027-03-02T10:00:00.000Z',
    }],
    page: 1,
    limit: 10,
    total: 1,
    totalPages: 1,
  },
};

const room = {
  roomId: 'room-1',
  name: '101',
  type: 'Double',
  beds: 2,
  maxOccupancy: 2,
  pricePerNightCents: 8500,
  totalCents: 25500,
  checkIn: '2027-03-10',
  checkOut: '2027-03-13',
  nights: 3,
  currency: 'USD',
};

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = String(input);
  if (path === '/api/hotels/hotel-1/reviews?page=1&limit=10') {
    return Response.json(reviewResponse);
  }
  if (path === '/api/hotels/hotel-1/rooms/available?checkIn=2027-03-10&checkOut=2027-03-13&page=1&limit=10') {
    return Response.json({ items: [room], page: 1, limit: 10, total: 1, totalPages: 1 });
  }
  if (path === '/api/hotel-bookings' && init?.method === 'POST') {
    return Response.json({ id: 'booking-1' }, { status: 201 });
  }
  return Response.json({ statusCode: 404, message: 'Not found' }, { status: 404 });
});

function wrapper({ children }: PropsWithChildren) {
  return <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>;
}

beforeEach(() => {
  mocks.push.mockReset();
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('HotelDetailsClient (HTL-02 / HTL-15 / HTL-24)', () => {
  it('shows hotel photos, amenities, policies, guest reviews and rooms for the chosen dates', async () => {
    render(
      <HotelDetailsClient id="hotel-1" checkIn="2027-03-10" checkOut="2027-03-13" initialHotel={hotel} />,
      { wrapper },
    );

    expect(screen.getByRole('heading', { name: 'Nile View Hotel' })).toBeInTheDocument();
    expect(screen.getByText('Rooftop Pool')).toBeInTheDocument();
    expect(screen.getByText(/14:00/)).toBeInTheDocument();
    expect(screen.getByText('At least 7 days before check-in: 50% refund')).toBeInTheDocument();
    expect(await screen.findByText('A lovely stay.')).toBeInTheDocument();
    expect(screen.getByText('Thank you for staying with us!')).toBeInTheDocument();
    expect(screen.getByText('Double room 101')).toBeInTheDocument();
    expect(screen.getByText('$85.00')).toBeInTheDocument();
    expect(screen.getByText('$255.00')).toBeInTheDocument();
  });

  it('creates a booking for selected rooms with their guest allocation and continues to checkout', async () => {
    const user = userEvent.setup();
    render(
      <HotelDetailsClient id="hotel-1" checkIn="2027-03-10" checkOut="2027-03-13" initialHotel={hotel} />,
      { wrapper },
    );

    await user.click(await screen.findByRole('checkbox', { name: 'Select room 101' }));
    await user.click(screen.getByRole('button', { name: 'Continue to booking' }));

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/checkout/hotel/booking-1'));
    const request = fetchMock.mock.calls.find(([input]) => String(input) === '/api/hotel-bookings');
    expect(request?.[1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({
        checkIn: '2027-03-10',
        checkOut: '2027-03-13',
        rooms: [{ roomId: 'room-1', adults: 1, children: 0 }],
      }),
    });
  });

  it('does not request rooms before dates are chosen', () => {
    render(<HotelDetailsClient id="hotel-1" checkIn="" checkOut="" initialHotel={hotel} />, { wrapper });

    expect(screen.getByText('Choose dates to see free rooms')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([input]) => String(input).includes('/rooms/available'))).toBe(false);
  });
});
