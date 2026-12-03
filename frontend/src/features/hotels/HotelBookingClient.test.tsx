import type { PropsWithChildren } from 'react';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import type { HotelDetails } from '@/api/hotels';
import { HotelBookingClient } from './HotelBookingClient';

const mocks = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('next/navigation', () => ({ useRouter: () => ({ push: mocks.push }) }));

const hotel: HotelDetails = {
  id: 'hotel-1',
  name: 'Nile View Hotel',
  address: '12 Corniche El Nil',
  cityId: 'CAI',
  countryCode: 'EG',
  description: 'A quiet stay beside the river.',
  photos: [],
  starRating: 4,
  amenities: ['wifi'],
  policies: {
    hotelId: 'hotel-1',
    checkInTime: '14:00',
    checkOutTime: '11:00',
    cancellationTiers: [],
  },
  averageRating: null,
  reviewCount: 0,
  reviews: [],
  rooms: null,
};

const rooms = [
  {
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
  },
  {
    roomId: 'room-2',
    name: '102',
    type: 'Family',
    beds: 3,
    maxOccupancy: 3,
    pricePerNightCents: 10000,
    totalCents: 30000,
    checkIn: '2027-03-10',
    checkOut: '2027-03-13',
    nights: 3,
    currency: 'USD',
  },
];

let bookingResponse: Response;

const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
  const path = String(input);
  if (path.startsWith('/api/hotels/hotel-1/rooms/available')) {
    return Response.json({ items: rooms, page: 1, limit: 10, total: rooms.length, totalPages: 1 });
  }
  if (path === '/api/hotel-bookings' && init?.method === 'POST') return bookingResponse;
  return Response.json({ statusCode: 404, message: 'Not found' }, { status: 404 });
});

function wrapper({ children }: PropsWithChildren) {
  return <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>;
}

function renderBooking() {
  return render(
    <HotelBookingClient
      id="hotel-1"
      checkIn="2027-03-10"
      checkOut="2027-03-13"
      initialHotel={hotel}
    />,
    { wrapper },
  );
}

beforeEach(() => {
  mocks.push.mockReset();
  fetchMock.mockClear();
  bookingResponse = Response.json({ id: 'booking-1' }, { status: 201 });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('HotelBookingClient (HTL-16 / HTL-18)', () => {
  it('updates the selected stay total and identifies the child age range', async () => {
    const user = userEvent.setup();
    renderBooking();

    await user.click(await screen.findByRole('checkbox', { name: 'Select room 101' }));
    let selection = screen.getByRole('region', { name: 'Your room selection' });
    expect(within(selection).getByText('$255.00')).toBeInTheDocument();
    expect(screen.getByLabelText('Children (ages 0-17) in room 101')).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Select room 102' }));
    selection = screen.getByRole('region', { name: 'Your room selection' });
    expect(within(selection).getByText('$555.00')).toBeInTheDocument();

    await user.click(screen.getByRole('checkbox', { name: 'Select room 101' }));
    selection = screen.getByRole('region', { name: 'Your room selection' });
    expect(within(selection).queryByText('$555.00')).not.toBeInTheDocument();
    expect(within(selection).getByText('$300.00')).toBeInTheDocument();
  });

  it('prevents a room from exceeding capacity and requires an adult across the reservation', async () => {
    const user = userEvent.setup();
    renderBooking();

    await user.click(await screen.findByRole('checkbox', { name: 'Select room 101' }));
    const children = screen.getByLabelText('Children (ages 0-17) in room 101');
    await user.selectOptions(children, '1');
    const adults = screen.getByLabelText('Adults in room 101');
    expect(adults.querySelector('option[value="2"]')).toBeNull();

    await user.selectOptions(adults, '0');
    expect(screen.getByRole('button', { name: 'Confirm rooms and continue' })).toBeDisabled();
    expect(screen.getByText('Assign at least one guest to each room and include an adult.')).toBeInTheDocument();
  });

  it('creates one hold with all selected room assignments and continues to checkout', async () => {
    const user = userEvent.setup();
    renderBooking();

    await user.click(await screen.findByRole('checkbox', { name: 'Select room 101' }));
    await user.click(screen.getByRole('checkbox', { name: 'Select room 102' }));
    await user.click(screen.getByRole('button', { name: 'Confirm rooms and continue' }));

    await waitFor(() => expect(mocks.push).toHaveBeenCalledWith('/checkout/hotel/booking-1'));
    const request = fetchMock.mock.calls.find(([input]) => String(input) === '/api/hotel-bookings');
    expect(request?.[1]).toMatchObject({
      method: 'POST',
      body: JSON.stringify({
        checkIn: '2027-03-10',
        checkOut: '2027-03-13',
        rooms: [
          { roomId: 'room-1', adults: 1, children: 0 },
          { roomId: 'room-2', adults: 1, children: 0 },
        ],
      }),
    });
  });

  it('shows backend field errors and maps date errors to their inputs', async () => {
    const user = userEvent.setup();
    bookingResponse = Response.json({
      statusCode: 400,
      message: 'Validation failed',
      details: [
        { field: 'checkIn', message: 'Check-in must be today or later.' },
        { field: 'checkOut', message: 'Check-out must be after check-in.' },
        { field: 'rooms.0.children', message: 'Room 101 exceeds its guest limit.' },
      ],
    }, { status: 400 });
    renderBooking();

    await user.click(await screen.findByRole('checkbox', { name: 'Select room 101' }));
    await user.click(screen.getByRole('button', { name: 'Confirm rooms and continue' }));

    expect(await screen.findByText('Check-in must be today or later.')).toBeInTheDocument();
    expect(screen.getByText('Check-out must be after check-in.')).toBeInTheDocument();
    expect(screen.getByText('Room 101 exceeds its guest limit.')).toBeInTheDocument();
    expect(screen.getByLabelText('Check-in')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Check-out')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('combobox', { name: /Children/ })).toHaveAttribute('aria-invalid', 'true');
    expect(mocks.push).not.toHaveBeenCalled();
  });
});
