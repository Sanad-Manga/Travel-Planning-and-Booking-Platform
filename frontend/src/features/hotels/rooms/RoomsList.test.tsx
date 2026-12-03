import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SWRConfig } from 'swr';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import { ConfirmProvider } from '@/components/ConfirmProvider';
import { RoomsList } from './RoomsList';

const toast = { success: vi.fn(), error: vi.fn() };
const push = vi.fn();
let auth = { user: { role: 'HOTEL_MODERATOR', hotelId: 'h1' } as { role: string; hotelId?: string } | null, loading: false };
vi.mock('@/components/ToastProvider', () => ({ useToast: () => toast }));
vi.mock('@/components/AuthProvider', () => ({ useAuth: () => auth }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const page = (items: unknown[], extra: object = {}) => ({ items, page: 1, limit: 10, total: items.length, totalPages: items.length ? 1 : 0, ...extra });
const room = (over: object = {}) => ({
  id: 'r1', hotelId: 'h1', name: '101', type: 'Double', beds: 2, maxOccupancy: 3, pricePerNightCents: 8550,
  currency: 'USD', isActive: true, createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z', ...over,
});

const fetchMock = vi.fn();
let rooms: unknown = page([]);
let createAnswer = () => json(room({ id: 'new1', name: '102' }), 201);

beforeEach(() => {
  auth = { user: { role: 'HOTEL_MODERATOR', hotelId: 'h1' }, loading: false };
  push.mockReset();
  toast.success.mockReset();
  rooms = page([]);
  createAnswer = () => json(room({ id: 'new1', name: '102' }), 201);
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string, init?: RequestInit) =>
    Promise.resolve(init?.method === 'POST' ? createAnswer() : json(rooms)));
  vi.stubGlobal('fetch', fetchMock);
});

const mount = () => render(
  <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>
    <ConfirmProvider><RoomsList /></ConfirmProvider>
  </SWRConfig>,
);
const posts = () => fetchMock.mock.calls.filter(([, init]) => init?.method === 'POST');

async function fillRoom() {
  await userEvent.type(screen.getByLabelText(/Room number or name/), '102');
  await userEvent.type(screen.getByLabelText(/Room type/), 'Suite');
  await userEvent.clear(screen.getByLabelText(/Beds/));
  await userEvent.type(screen.getByLabelText(/Beds/), '2');
  await userEvent.type(screen.getByLabelText(/Price per night/), '120.5');
}

describe('RoomsList (HTL-03)', () => {
  it('lists the rooms of my hotel with type, beds, guests, price and sale status', async () => {
    rooms = page([room(), room({ id: 'r2', name: '201', isActive: false, pricePerNightCents: 10000 })]);
    mount();
    const table = await screen.findByRole('table');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/hotels/h1/rooms?page=1&limit=10');
    const [, first, second] = within(table).getAllByRole('row');
    expect(within(first).getByRole('link', { name: '101' })).toHaveAttribute('href', '/hotel/rooms/r1');
    expect(first).toHaveTextContent('$85.50');
    expect(first).toHaveTextContent('On sale');
    expect(second).toHaveTextContent('Off sale');
  });

  it('shows an empty state that opens the add form', async () => {
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Add room' }));
    expect(screen.getByRole('heading', { name: 'Add a room' })).toBeInTheDocument();
  });

  it('checks the room before sending anything', async () => {
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Add room' }));
    await userEvent.clear(screen.getByLabelText(/Maximum guests/));
    await userEvent.type(screen.getByLabelText(/Maximum guests/), '0');
    await userEvent.click(screen.getAllByRole('button', { name: 'Add room' }).at(-1)!);
    expect(await screen.findByText('Enter a room number or name.')).toBeInTheDocument();
    expect(screen.getByText('The maximum number of guests must be at least 1.')).toBeInTheDocument();
    expect(screen.getByText('Enter a price like 85 or 85.50.')).toBeInTheDocument();
    expect(posts()).toHaveLength(0);
  });

  it('adds a room with the price in integer cents and opens it', async () => {
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Add room' }));
    await fillRoom();
    await userEvent.click(screen.getAllByRole('button', { name: 'Add room' }).at(-1)!);
    await waitFor(() => expect(push).toHaveBeenCalledWith('/hotel/rooms/new1'));
    expect(posts()[0][0]).toBe('/api/hotels/h1/rooms');
    expect(JSON.parse(posts()[0][1].body)).toEqual({ name: '102', type: 'Suite', beds: 2, maxOccupancy: 2, pricePerNightCents: 12050 });
    expect(toast.success).toHaveBeenCalledWith('Room 102 added. Now set when it can be booked.');
  });

  it('shows a duplicate room number (409) on the name field', async () => {
    createAnswer = () => json({ statusCode: 409, message: 'A room with this number or name already exists in this hotel' }, 409);
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Add room' }));
    await fillRoom();
    await userEvent.click(screen.getAllByRole('button', { name: 'Add room' }).at(-1)!);
    expect(await screen.findByText('A room with this number or name already exists in your hotel.')).toBeInTheDocument();
    expect(screen.getByLabelText(/Room number or name/)).toHaveAttribute('aria-invalid', 'true');
    expect(push).not.toHaveBeenCalled();
  });

  it('says so when the moderator account has no hotel', () => {
    auth = { user: { role: 'HOTEL_MODERATOR' }, loading: false };
    mount();
    expect(screen.getByRole('alert')).toHaveTextContent('not linked to a hotel');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
