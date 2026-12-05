import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HotelBookingDetails } from '@/api/hotelBookings';
import { swrDefaults } from '@/api/useApi';
import { ConfirmProvider } from '@/components/ConfirmProvider';
import { HotelReservationDetails } from '../HotelReservationDetails';
import { HotelStayReview } from './HotelStayReview';

const toast = { success: vi.fn(), error: vi.fn() };
vi.mock('@/components/ToastProvider', () => ({ useToast: () => toast }));

const json = (body: unknown, status = 200) => new Response(status === 204 ? null : JSON.stringify(body), { status });
const savedReview = { id: 'v1', rating: 4, comment: 'Lovely view of the Nile.', authorName: 'Mona', createdAt: '2027-03-14T10:00:00.000Z' };

const fetchMock = vi.fn();
let answer: (method: string, url: string) => Response;
const onChanged = vi.fn();

beforeEach(() => {
  toast.success.mockReset();
  onChanged.mockReset();
  answer = () => json(savedReview, 201);
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string, init?: RequestInit) => Promise.resolve(answer(init?.method ?? 'GET', String(url))));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const sent = (method: string) => fetchMock.mock.calls.filter(([, init]) => init?.method === method);
const bodyOf = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string);

const mount = (initialReview: typeof savedReview | null = null) => render(
  <ConfirmProvider><HotelStayReview bookingId="reservation-1" initialReview={initialReview} onChanged={onChanged} /></ConfirmProvider>,
);

describe('HotelStayReview (HTL-23)', () => {
  it('checks the rating and the length before sending anything', async () => {
    mount();
    await userEvent.click(screen.getByRole('button', { name: 'Submit review' }));
    expect(await screen.findByText('Choose a rating from 1 to 5 stars.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Your review (optional)')).toHaveAttribute('maxlength', '1000');
  });

  it('submits one rating and an optional review for the reservation', async () => {
    mount();
    await userEvent.click(screen.getByRole('radio', { name: /4 stars/ }));
    await userEvent.type(screen.getByLabelText('Your review (optional)'), ' Lovely view of the Nile. ');
    expect(screen.getByText('26/1000 characters')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Submit review' }));
    await waitFor(() => expect(sent('POST')).toHaveLength(1));
    expect(sent('POST')[0][0]).toBe('/api/hotel-bookings/reservation-1/review');
    expect(bodyOf(sent('POST')[0])).toEqual({ rating: 4, comment: 'Lovely view of the Nile.' });
    expect(await screen.findByRole('heading', { name: 'Your review' })).toBeInTheDocument();
    expect(screen.getByText('4 out of 5 stars')).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Thank you. Your review is published.');
    expect(onChanged).toHaveBeenCalled();
  });

  it('sends a rating without text when the review is left blank', async () => {
    mount();
    await userEvent.click(screen.getByRole('radio', { name: /5 stars/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Submit review' }));
    await waitFor(() => expect(sent('POST')).toHaveLength(1));
    expect(bodyOf(sent('POST')[0])).toEqual({ rating: 5 });
  });

  it('says so when the stay was already reviewed (409)', async () => {
    answer = () => json({ statusCode: 409, message: 'A review already exists for this reservation' }, 409);
    mount();
    await userEvent.click(screen.getByRole('radio', { name: /3 stars/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Submit review' }));
    expect(await screen.findByText('You have already reviewed this stay. Each stay can have one review.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Submit review' })).toBeNull();
  });

  it('shows other failures next to the form and keeps what was typed', async () => {
    answer = () => json({ statusCode: 403, message: 'Only a completed stay can be reviewed' }, 403);
    mount();
    await userEvent.click(screen.getByRole('radio', { name: /2 stars/ }));
    await userEvent.click(screen.getByRole('button', { name: 'Submit review' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /2 stars/ })).toBeChecked();
  });

  it('edits the rating and text with PATCH /reviews/:id', async () => {
    answer = () => json({ ...savedReview, rating: 2, comment: 'Noisy at night.' });
    mount(savedReview);
    expect(screen.getByText('Lovely view of the Nile.')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Edit review' }));
    expect(screen.getByRole('radio', { name: /4 stars/ })).toBeChecked();
    await userEvent.click(screen.getByRole('radio', { name: /2 stars/ }));
    const text = screen.getByLabelText('Your review (optional)');
    await userEvent.clear(text);
    await userEvent.type(text, 'Noisy at night.');
    await userEvent.click(screen.getByRole('button', { name: 'Save review' }));
    await waitFor(() => expect(sent('PATCH')).toHaveLength(1));
    expect(sent('PATCH')[0][0]).toBe('/api/reviews/v1');
    expect(bodyOf(sent('PATCH')[0])).toEqual({ rating: 2, comment: 'Noisy at night.' });
    expect(await screen.findByText('Noisy at night.')).toBeInTheDocument();
    expect(screen.getByText('2 out of 5 stars')).toBeInTheDocument();
  });

  it('cancelling an edit sends nothing and keeps the review', async () => {
    mount(savedReview);
    await userEvent.click(screen.getByRole('button', { name: 'Edit review' }));
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByText('Lovely view of the Nile.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('asks before deleting, and sends nothing when the traveller cancels', async () => {
    mount(savedReview);
    await userEvent.click(screen.getByRole('button', { name: 'Delete review' }));
    const dialog = await screen.findByRole('alertdialog');
    expect(dialog).toHaveTextContent('Delete your review?');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(sent('DELETE')).toHaveLength(0);
    expect(screen.getByText('Lovely view of the Nile.')).toBeInTheDocument();
  });

  it('deletes after confirmation and offers the form again', async () => {
    answer = () => json(null, 204);
    mount(savedReview);
    await userEvent.click(screen.getByRole('button', { name: 'Delete review' }));
    await userEvent.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Delete review' }));
    await waitFor(() => expect(sent('DELETE')).toHaveLength(1));
    expect(sent('DELETE')[0][0]).toBe('/api/reviews/v1');
    expect(await screen.findByRole('button', { name: 'Submit review' })).toBeInTheDocument();
    expect(toast.success).toHaveBeenCalledWith('Your review is deleted.');
  });
});

describe('the reservation page shows the review section only for a completed stay', () => {
  const booking = (over: Partial<HotelBookingDetails>): HotelBookingDetails => ({
    id: 'reservation-1', hotelId: 'hotel-1', checkIn: '2027-03-10', checkOut: '2027-03-13', nights: 3, rooms: [],
    totalCents: 25500, currency: 'USD', status: 'CONFIRMED', holdExpiresAt: null, bookingReference: 'HTL-1A2B3C4D',
    hotel: { id: 'hotel-1', name: 'Nile View Hotel', address: '12 Corniche', cityId: 'CAI', checkInTime: '15:00', checkOutTime: '11:00' },
    guests: { adults: 2, children: 0 }, group: 'UPCOMING', refund: null, refundDueCents: 0, createdAt: '2027-03-01T10:00:00.000Z', review: null,
    ...over,
  });

  const mountPage = (initialBooking: HotelBookingDetails) => {
    answer = (method, url) => (url.endsWith('/cancel-preview') ? json({ statusCode: 409, message: 'Not cancellable' }, 409) : json(initialBooking));
    return render(
      <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>
        <ConfirmProvider><HotelReservationDetails id="reservation-1" initialBooking={initialBooking} /></ConfirmProvider>
      </SWRConfig>,
    );
  };

  it('offers the review form on a completed stay', async () => {
    mountPage(booking({ status: 'COMPLETED', group: 'PAST' }));
    expect(await screen.findByRole('heading', { name: 'Review your stay' })).toBeInTheDocument();
  });

  it('shows the saved review once the reservation includes it', async () => {
    mountPage(booking({ status: 'COMPLETED', group: 'PAST', review: savedReview }));
    expect(await screen.findByRole('heading', { name: 'Your review' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit review' })).toBeInTheDocument();
  });

  it('has no review form before the stay is completed', async () => {
    mountPage(booking({ status: 'CONFIRMED' }));
    expect(await screen.findByRole('heading', { name: 'Stay' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: /review/i })).toBeNull();
  });
});
