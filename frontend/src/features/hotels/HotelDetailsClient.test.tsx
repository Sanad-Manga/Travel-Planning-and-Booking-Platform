import type { PropsWithChildren } from 'react';
import { act, render, screen, waitFor } from '@testing-library/react';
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

type Handler = (url: string, init?: RequestInit) => Response | Promise<Response> | undefined;

let handlers: { reviews?: Handler; rooms?: Handler; booking?: Handler } = {};

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = String(input);
  if (path.startsWith('/api/hotels/hotel-1/reviews')) {
    const handled = handlers.reviews?.(path, init);
    if (handled) return handled;
    return Response.json(reviewResponse);
  }
  if (path.startsWith('/api/hotels/hotel-1/rooms/available')) {
    const handled = handlers.rooms?.(path, init);
    if (handled) return handled;
    return Response.json({ items: [room], page: 1, limit: 10, total: 1, totalPages: 1 });
  }
  if (path === '/api/hotel-bookings' && init?.method === 'POST') {
    const handled = handlers.booking?.(path, init);
    if (handled) return handled;
    return Response.json({ id: 'booking-1' }, { status: 201 });
  }
  return Response.json({ statusCode: 404, message: 'Not found' }, { status: 404 });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((resolvePromise) => {
    resolve = resolvePromise;
  });
  return { promise, resolve };
}

function wrapper({ children }: PropsWithChildren) {
  return <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>;
}

function renderHotel() {
  return render(
    <HotelDetailsClient id="hotel-1" checkIn="2027-03-10" checkOut="2027-03-13" initialHotel={hotel} />,
    { wrapper },
  );
}

beforeEach(() => {
  mocks.push.mockReset();
  fetchMock.mockClear();
  handlers = {};
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('HotelDetailsClient (HTL-02 / HTL-15 / HTL-24)', () => {
  it('shows hotel photos, amenities, policies, guest reviews and rooms for the chosen dates', async () => {
    renderHotel();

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
    renderHotel();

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

  it('shows a review skeleton until the first page of reviews arrives', async () => {
    const reviews = deferred<Response>();
    handlers.reviews = () => reviews.promise;
    renderHotel();

    expect(screen.getByLabelText('Guest reviews', { selector: '[aria-busy="true"]' })).toBeInTheDocument();

    await act(async () => {
      reviews.resolve(Response.json(reviewResponse));
    });
    expect(await screen.findByText('A lovely stay.')).toBeInTheDocument();
  });

  it('shows an empty state when the hotel has no reviews yet', async () => {
    handlers.reviews = () => Response.json({
      averageRating: null,
      reviewCount: 0,
      reviews: { items: [], page: 1, limit: 10, total: 0, totalPages: 0 },
    });
    renderHotel();

    expect(await screen.findByText('No reviews yet')).toBeInTheDocument();
    expect(screen.getByText(/No guest ratings yet/)).toBeInTheDocument();
  });

  it('offers Retry when reviews fail, then shows the real list', async () => {
    const user = userEvent.setup();
    let calls = 0;
    handlers.reviews = () => {
      calls += 1;
      return calls === 1
        ? Response.json({ statusCode: 500, message: 'Reviews are down' }, { status: 500 })
        : Response.json(reviewResponse);
    };
    renderHotel();

    expect(await screen.findByText('We couldn’t load the reviews')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('A lovely stay.')).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  it('pages through reviews and requests the next page', async () => {
    const user = userEvent.setup();
    handlers.reviews = (path) => Response.json({
      ...reviewResponse,
      reviews: path.includes('page=2')
        ? {
            items: [{ ...reviewResponse.reviews.items[0], id: 'review-2', comment: 'Even better the second time.' }],
            page: 2,
            limit: 10,
            total: 11,
            totalPages: 2,
          }
        : {
            ...reviewResponse.reviews,
            total: 11,
            totalPages: 2,
          },
    });
    renderHotel();

    expect(await screen.findByText('A lovely stay.')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Next page' }));

    expect(await screen.findByText('Even better the second time.')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([input]) => String(input) === '/api/hotels/hotel-1/reviews?page=2&limit=10')).toBe(true);
  });

  it('shows an empty state when no room is free for the chosen dates', async () => {
    handlers.rooms = () => Response.json({ items: [], page: 1, limit: 10, total: 0, totalPages: 0 });
    renderHotel();

    expect(await screen.findByText('No rooms are free for these dates')).toBeInTheDocument();
  });

  it('offers Retry when the free-room request fails, then shows the rooms', async () => {
    const user = userEvent.setup();
    let calls = 0;
    handlers.rooms = () => {
      calls += 1;
      return calls === 1
        ? Response.json({ statusCode: 500, message: 'Rooms are down' }, { status: 500 })
        : Response.json({ items: [room], page: 1, limit: 10, total: 1, totalPages: 1 });
    };
    renderHotel();

    expect(await screen.findByText('We couldn’t load the available rooms')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Double room 101')).toBeInTheDocument();
    expect(calls).toBe(2);
  });

  it('shows booking field errors on the dates and in the selection panel, and clears them on change', async () => {
    const user = userEvent.setup();
    handlers.booking = () => Response.json({
      statusCode: 400,
      message: 'Validation failed',
      details: [
        { field: 'checkIn', message: 'Check-in must be today or later.' },
        { field: 'checkOut', message: 'Check-out must be after check-in.' },
        { field: 'rooms', message: 'Choose at least one room.' },
      ],
    }, { status: 400 });
    renderHotel();

    const roomCheckbox = await screen.findByRole('checkbox', { name: 'Select room 101' });
    await user.click(roomCheckbox);
    await user.click(screen.getByRole('button', { name: 'Continue to booking' }));

    expect(await screen.findByText('Check-in must be today or later.')).toBeInTheDocument();
    expect(screen.getByText('Check-out must be after check-in.')).toBeInTheDocument();
    expect(screen.getByText('Choose at least one room.')).toBeInTheDocument();
    expect(screen.getByLabelText('Check-in')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Check-out')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.queryByText('We couldn’t start your booking')).not.toBeInTheDocument();
    expect(mocks.push).not.toHaveBeenCalled();

    await user.click(roomCheckbox);

    expect(screen.queryByText('Check-in must be today or later.')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Check-in')).not.toHaveAttribute('aria-invalid');
  });
});
