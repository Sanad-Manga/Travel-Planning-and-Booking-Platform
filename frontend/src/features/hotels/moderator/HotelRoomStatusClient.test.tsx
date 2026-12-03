import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HotelRoomStatusItem, HotelRoomStatusPage } from '@/api/hotels';
import { swrDefaults } from '@/api/useApi';
import { HotelRoomStatusClient } from './HotelRoomStatusClient';

const state = vi.hoisted(() => ({
  auth: { user: null as null | { role: string; hotelId: string }, loading: false },
}));
const fetchMock = vi.fn();

vi.mock('@/components/AuthProvider', () => ({ useAuth: () => state.auth }));

function dateOffset(value: string, days: number): string {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function makeRoom(name = '101', roomId = 'room-1'): HotelRoomStatusItem {
  const from = today();
  return {
    roomId,
    name,
    type: 'Double',
    isActive: true,
    days: [
      { date: from, status: 'AVAILABLE' },
      {
        date: dateOffset(from, 1),
        status: 'BOOKED',
        reservation: {
          id: 'booking-1',
          reference: 'HTL-BOOKED-1',
          status: 'CONFIRMED',
          checkIn: dateOffset(from, 1),
          checkOut: dateOffset(from, 3),
        },
      },
      { date: dateOffset(from, 2), status: 'BLOCKED', blockedReason: 'BLOCKED_RANGE' },
    ],
  };
}

function makePage(items: HotelRoomStatusItem[] = [makeRoom()]): HotelRoomStatusPage {
  return { items, page: 1, limit: 10, total: items.length, totalPages: items.length ? 1 : 0 };
}

function mount() {
  const user = userEvent.setup();
  render(
    <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0, shouldRetryOnError: false }}>
      <HotelRoomStatusClient />
    </SWRConfig>,
  );
  return user;
}

beforeEach(() => {
  state.auth = { user: { role: 'HOTEL_MODERATOR', hotelId: 'hotel-1' }, loading: false };
  fetchMock.mockReset().mockResolvedValue(Response.json(makePage()));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('HotelRoomStatusClient (HTL-08)', () => {
  it('shows each room’s daily statuses, reservation reference, and blocked reason', async () => {
    mount();

    expect(await screen.findByRole('heading', { name: 'Room 101' })).toBeInTheDocument();
    expect(screen.getByText('Available')).toBeInTheDocument();
    expect(screen.getByText('Booked')).toBeInTheDocument();
    expect(screen.getByText('HTL-BOOKED-1')).toBeInTheDocument();
    expect(screen.getByText('Blocked')).toBeInTheDocument();
    expect(screen.getByText('Blocked by the hotel')).toBeInTheDocument();

    const requestUrl = String(fetchMock.mock.calls[0][0]);
    expect(requestUrl).toContain(`/api/hotels/hotel-1/availability?from=${today()}&to=${dateOffset(today(), 6)}&page=1&limit=10`);
  });

  it('validates the maximum inclusive date range before requesting data', async () => {
    const user = mount();
    await screen.findByRole('heading', { name: 'Room 101' });

    fireEvent.change(screen.getByLabelText(/From/), { target: { value: '2027-01-01' } });
    fireEvent.change(screen.getByLabelText(/To/), { target: { value: '2027-03-04' } });
    await user.click(screen.getByRole('button', { name: 'Show room status' }));

    expect(await screen.findByText('Choose a range of 62 days or fewer.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('applies a valid range and paginates room results', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const requestUrl = new URL(String(input), 'http://localhost');
      const page = Number(requestUrl.searchParams.get('page'));
      return Promise.resolve(Response.json({
        items: [makeRoom(page === 1 ? '101' : '102', `room-${page}`)],
        page,
        limit: 10,
        total: 11,
        totalPages: 2,
      }));
    });
    const user = mount();

    await screen.findByRole('heading', { name: 'Room 101' });
    fireEvent.change(screen.getByLabelText(/From/), { target: { value: '2027-01-01' } });
    fireEvent.change(screen.getByLabelText(/To/), { target: { value: '2027-01-03' } });
    await user.click(screen.getByRole('button', { name: 'Show room status' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(String(fetchMock.mock.calls[1][0])).toContain('from=2027-01-01&to=2027-01-03');

    await user.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByRole('heading', { name: 'Room 102' })).toBeInTheDocument();
    expect(String(fetchMock.mock.calls[2][0])).toContain('page=2');
  });

  it('shows an explicit empty state when the hotel has no rooms', async () => {
    fetchMock.mockResolvedValue(Response.json(makePage([])));
    mount();

    expect(await screen.findByRole('heading', { name: 'No rooms to show' })).toBeInTheDocument();
  });

  it('offers retry when room statuses cannot be loaded', async () => {
    fetchMock.mockReset()
      .mockResolvedValueOnce(Response.json({ statusCode: 500, message: 'Unavailable' }, { status: 500 }))
      .mockResolvedValueOnce(Response.json(makePage()));
    const user = mount();

    expect(await screen.findByText('Room statuses could not be loaded')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    expect(await screen.findByRole('heading', { name: 'Room 101' })).toBeInTheDocument();
  });
});
