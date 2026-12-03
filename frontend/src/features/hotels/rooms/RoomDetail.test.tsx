import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SWRConfig } from 'swr';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import { ConfirmProvider } from '@/components/ConfirmProvider';
import { RoomDetail } from './RoomDetail';

const toast = { success: vi.fn(), error: vi.fn() };
const replace = vi.fn();
vi.mock('@/components/ToastProvider', () => ({ useToast: () => toast }));
vi.mock('@/components/AuthProvider', () => ({ useAuth: () => ({ user: { role: 'HOTEL_MODERATOR', hotelId: 'h1' }, loading: false }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));

const json = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status });
const conflict = (message: string) => json({ statusCode: 409, message }, 409);
const details = (over: object = {}) => ({
  id: 'r1', hotelId: 'h1', name: '101', type: 'Double', beds: 2, maxOccupancy: 3, pricePerNightCents: 8550, currency: 'USD',
  isActive: true, createdAt: '2026-12-01T10:00:00.000Z', updatedAt: '2026-12-01T10:00:00.000Z',
  availability: [{ id: 'a1', roomId: 'r1', hotelId: 'h1', startDate: '2027-03-01', endDate: '2027-03-31' }],
  blockedRanges: [{ id: 'b1', roomId: 'r1', hotelId: 'h1', startDate: '2027-03-10', endDate: '2027-03-12' }],
  ...over,
});

const fetchMock = vi.fn();
let getAnswer: () => Response;
let writeAnswer: (method: string, body: unknown) => Response;

beforeEach(() => {
  replace.mockReset();
  toast.success.mockReset();
  getAnswer = () => json(details());
  writeAnswer = () => json({});
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string, init?: RequestInit) => Promise.resolve(
    !init?.method || init.method === 'GET' ? getAnswer() : writeAnswer(init.method, init.body ? JSON.parse(init.body as string) : undefined)));
  vi.stubGlobal('fetch', fetchMock);
});

const mount = () => render(
  <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>
    <ConfirmProvider><RoomDetail roomId="r1" /></ConfirmProvider>
  </SWRConfig>,
);
const writes = (method: string) => fetchMock.mock.calls.filter(([, init]) => init?.method === method);
const bodyOf = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string);

/** Fill one DateRangeForm, found by its submit button. */
async function submitRange(button: string, start: string, end: string, startLabel: string | RegExp = /^From/, endLabel: string | RegExp = /Check-out day/) {
  const form = screen.getByRole('button', { name: button }).closest('form')!;
  fireEvent.change(within(form).getByLabelText(startLabel), { target: { value: start } });
  fireEvent.change(within(form).getByLabelText(endLabel), { target: { value: end } });
  await userEvent.click(within(form).getByRole('button', { name: button }));
}

describe('RoomDetail (HTL-03..06)', () => {
  it('shows the room, its bookable dates and its blocked dates', async () => {
    mount();
    expect(await screen.findByRole('heading', { level: 1, name: 'Room 101' })).toBeInTheDocument();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/hotels/h1/rooms/r1');
    expect(screen.getByText(/Double · \$85\.50 per night · On sale/)).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Bookable dates' })).getByText(/0?1 Mar 2027 → 31 Mar 2027/)).toBeInTheDocument();
    expect(within(screen.getByRole('list', { name: 'Blocked dates' })).getByText(/10 Mar 2027 → 12 Mar 2027/)).toBeInTheDocument();
    // Name and type cannot be changed; the rest is prefilled from the backend.
    expect(screen.getByLabelText(/Room number or name/)).toHaveAttribute('readonly');
    expect(screen.getByLabelText(/Price per night \(USD\)/)).toHaveValue('85.50');
  });

  it('saves beds, guests and price only, the price in cents (HTL-05)', async () => {
    mount();
    const price = await screen.findByLabelText(/Price per night/);
    await userEvent.clear(price);
    await userEvent.type(price, '99');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(writes('PATCH')).toHaveLength(1));
    expect(writes('PATCH')[0][0]).toBe('/api/hotels/h1/rooms/r1');
    expect(bodyOf(writes('PATCH')[0])).toEqual({ beds: 2, maxOccupancy: 3, pricePerNightCents: 9900 });
  });

  it('adds bookable dates (HTL-04) and explains an overlap (409)', async () => {
    mount();
    await screen.findByRole('heading', { level: 1, name: 'Room 101' });
    await submitRange('Add dates', '2027-04-01', '2027-04-15');
    await waitFor(() => expect(writes('POST')).toHaveLength(1));
    expect(writes('POST')[0][0]).toBe('/api/hotels/h1/rooms/r1/availability');
    expect(bodyOf(writes('POST')[0])).toEqual({ startDate: '2027-04-01', endDate: '2027-04-15' });
    expect(toast.success).toHaveBeenCalledWith(expect.stringMatching(/^Room can be booked from 0?1 Apr 2027 to 15 Apr 2027.$/));

    writeAnswer = () => conflict('This range overlaps an existing availability range of the room');
    await submitRange('Add dates', '2027-03-05', '2027-03-08');
    expect(await screen.findByText('These dates overlap dates the room already has. Change that range instead.')).toBeInTheDocument();
  });

  it('checks the dates before sending: the end must be after the start', async () => {
    mount();
    await screen.findByRole('heading', { level: 1, name: 'Room 101' });
    await submitRange('Add dates', '2027-04-15', '2027-04-15');
    expect(await screen.findByText('The end date must be after the start date.')).toBeInTheDocument();
    expect(writes('POST')).toHaveLength(0);
  });

  it('changes an existing range by its id (HTL-05)', async () => {
    mount();
    await userEvent.click(await screen.findByRole('button', { name: /Change dates 0?1 Mar 2027 to 31 Mar 2027/ }));
    const form = screen.getByRole('button', { name: 'Save dates' }).closest('form')!;
    expect(within(form).getByLabelText(/^From/)).toHaveValue('2027-03-01');
    fireEvent.change(within(form).getByLabelText(/Check-out day/), { target: { value: '2027-04-10' } });
    await userEvent.click(within(form).getByRole('button', { name: 'Save dates' }));
    await waitFor(() => expect(writes('PATCH')).toHaveLength(1));
    expect(bodyOf(writes('PATCH')[0])).toEqual({ rangeId: 'a1', startDate: '2027-03-01', endDate: '2027-04-10' });
  });

  it('blocks dates (HTL-06) and explains a clash with a booking (409)', async () => {
    mount();
    await screen.findByRole('heading', { level: 1, name: 'Room 101' });
    await submitRange('Block dates', '2027-03-20', '2027-03-22', /First blocked night/, /Bookable again on/);
    await waitFor(() => expect(writes('PATCH')).toHaveLength(1));
    expect(bodyOf(writes('PATCH')[0])).toEqual({ block: { startDate: '2027-03-20', endDate: '2027-03-22' } });

    writeAnswer = () => conflict('A confirmed reservation overlaps these dates');
    await submitRange('Block dates', '2027-03-05', '2027-03-06', /First blocked night/, /Bookable again on/);
    expect(await screen.findByText('There is a booking, a payment in progress or another block on those dates.')).toBeInTheDocument();
  });

  it('asks before deleting, and sends nothing when the moderator cancels', async () => {
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Delete room' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('This cannot be undone.');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(writes('DELETE')).toHaveLength(0);
  });

  it('deletes a room that was never booked and goes back to the list', async () => {
    writeAnswer = () => json(null, 204);
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Delete room' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete room' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/hotel/rooms'));
    expect(writes('DELETE')[0][0]).toBe('/api/hotels/h1/rooms/r1');
  });

  it('when the backend refuses to delete a booked room (409), offers to take it off sale instead', async () => {
    writeAnswer = (method) => (method === 'DELETE' ? conflict('Room has reservations') : json(details({ isActive: false })));
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Delete room' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete room' }));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('This room has bookings, so it cannot be deleted. You can take it off sale instead.');
    expect(replace).not.toHaveBeenCalled();

    await userEvent.click(within(alert).getByRole('button', { name: 'Take off sale' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Take off sale' }));
    await waitFor(() => expect(writes('PATCH')).toHaveLength(1));
    expect(bodyOf(writes('PATCH')[0])).toEqual({ isActive: false });
  });

  it('puts a room back on sale without asking', async () => {
    getAnswer = () => json(details({ isActive: false }));
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Put back on sale' }));
    await waitFor(() => expect(writes('PATCH')).toHaveLength(1));
    expect(bodyOf(writes('PATCH')[0])).toEqual({ isActive: true });
  });

  it("says not found for a room that is not in the moderator's hotel", async () => {
    getAnswer = () => json({ statusCode: 404, message: 'Room not found' }, 404);
    mount();
    expect(await screen.findByRole('heading', { name: 'Room not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to rooms' })).toHaveAttribute('href', '/hotel/rooms');
  });
});
