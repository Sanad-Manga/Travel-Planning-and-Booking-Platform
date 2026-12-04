import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HotelCancellationPreview, HotelCancellationResult } from '@/api/hotelBookings';
import { swrDefaults } from '@/api/useApi';
import { ConfirmProvider } from '@/components/ConfirmProvider';
import { HotelReservationCancellation } from './HotelReservationCancellation';

const fetchMock = vi.fn();

const preview: HotelCancellationPreview = {
  bookingId: 'reservation-1',
  checkIn: '2027-03-10',
  checkInAt: '2027-03-10T15:00:00.000Z',
  daysBeforeCheckIn: 12.5,
  totalCents: 25500,
  currency: 'USD',
  refundCents: 12750,
  nonRefundableCents: 12750,
};

const cancellation: HotelCancellationResult = {
  booking: {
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
    status: 'CANCELLED',
    holdExpiresAt: null,
    bookingReference: 'HTL-1A2B3C4D',
  },
  refund: {
    id: 'refund-1',
    bookingType: 'HOTEL',
    bookingId: 'reservation-1',
    status: 'PENDING',
    amountCents: 12750,
    currency: 'USD',
    createdAt: '2027-03-01T10:00:00.000Z',
  },
};

function mount(onCancelled = vi.fn(), onCancellationPendingRefund = vi.fn(), refundDueCents?: number) {
  const user = userEvent.setup();
  render(
    <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>
      <ConfirmProvider>
        <HotelReservationCancellation
          id="reservation-1"
          bookingStatus={refundDueCents ? 'CANCELLED' : 'CONFIRMED'}
          refundDueCents={refundDueCents}
          onCancelled={onCancelled}
          onCancellationPendingRefund={onCancellationPendingRefund}
        />
      </ConfirmProvider>
    </SWRConfig>,
  );
  return { user, onCancelled, onCancellationPendingRefund };
}

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.endsWith('/cancel-preview')) return Promise.resolve(Response.json(preview));
    if (url.endsWith('/cancel') && init?.method === 'POST') return Promise.resolve(Response.json(cancellation));
    throw new Error(`Unexpected request: ${init?.method ?? 'GET'} ${url}`);
  });
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('HotelReservationCancellation (HTL-21)', () => {
  it('shows the computed refund tier, confirms the whole cancellation, and reports the refund result', async () => {
    const { user, onCancelled } = mount();

    expect(await screen.findByText(/Applied cancellation tier: 50% refund/)).toHaveTextContent(
      'based on 12.5 days before check-in',
    );
    expect(screen.getAllByText('$127.50')).toHaveLength(2);

    await user.click(screen.getByRole('button', { name: 'Cancel reservation' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Cancel this reservation?' });
    expect(within(dialog).getByText(/The applicable tier refunds 50%/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel reservation' }));

    expect(await screen.findByText('Reservation cancelled')).toBeInTheDocument();
    expect(screen.getByText(/Refund: \$127\.50/)).toBeInTheDocument();
    expect(onCancelled).toHaveBeenCalledWith(cancellation);
    expect(fetchMock).toHaveBeenCalledWith(
      '/api/hotel-bookings/reservation-1/cancel',
      expect.objectContaining({ method: 'POST', body: JSON.stringify({ expectedRefundAmountCents: 12750 }) }),
    );
  });

  it('reports the no-refund outcome when the applicable tier refunds zero', async () => {
    const zeroRefundPreview = { ...preview, daysBeforeCheckIn: 0.5, refundCents: 0, nonRefundableCents: 25500 };
    const zeroRefundResult = { ...cancellation, refund: null };
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/cancel-preview')) return Promise.resolve(Response.json(zeroRefundPreview));
      if (url.endsWith('/cancel') && init?.method === 'POST') return Promise.resolve(Response.json(zeroRefundResult));
      throw new Error(`Unexpected request: ${init?.method ?? 'GET'} ${url}`);
    });
    const { user } = mount();

    expect(await screen.findByText(/Applied cancellation tier: 0% refund/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel reservation' }));
    const dialog = screen.getByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel reservation' }));

    expect(await screen.findByText('No refund applies under the hotel’s cancellation tiers.')).toBeInTheDocument();
  });

  it('offers an idempotent refund retry when cancellation succeeds but issuing the refund fails', async () => {
    let cancelAttempts = 0;
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.endsWith('/cancel-preview')) return Promise.resolve(Response.json(preview));
      if (url.endsWith('/cancel') && init?.method === 'POST') {
        cancelAttempts += 1;
        if (cancelAttempts === 1) {
          return Promise.resolve(Response.json({ statusCode: 503, message: 'Refund service unavailable' }, { status: 503 }));
        }
        return Promise.resolve(Response.json(cancellation));
      }
      throw new Error(`Unexpected request: ${init?.method ?? 'GET'} ${url}`);
    });
    const { user, onCancellationPendingRefund } = mount();

    await screen.findByText(/Applied cancellation tier: 50% refund/);
    await user.click(screen.getByRole('button', { name: 'Cancel reservation' }));
    const dialog = screen.getByRole('alertdialog');
    await user.click(within(dialog).getByRole('button', { name: 'Cancel reservation' }));

    expect(await screen.findByText('Your reservation was cancelled and its rooms were released, but the refund could not be issued.')).toBeInTheDocument();
    expect(onCancellationPendingRefund).toHaveBeenCalledOnce();
    await user.click(screen.getByRole('button', { name: 'Retry refund' }));

    await waitFor(() => expect(screen.getByText('Reservation cancelled')).toBeInTheDocument());
    expect(cancelAttempts).toBe(2);
  });

  it('still offers the refund retry after a reload', async () => {
    const { user } = mount(vi.fn(), vi.fn(), 12750);

    await user.click(screen.getByRole('button', { name: 'Retry refund' }));

    expect(await screen.findByText('Reservation cancelled')).toBeInTheDocument();
  });

  it('shows an ineligible cancellation error without offering confirmation', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const url = String(input);
      if (url.endsWith('/cancel-preview')) {
        return Promise.resolve(
          Response.json({ statusCode: 409, message: 'Check-in has started' }, { status: 409 }),
        );
      }
      throw new Error(`Unexpected request: ${url}`);
    });
    mount();

    expect(await screen.findByText('Check-in has started')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel reservation' })).not.toBeInTheDocument();
  });
});

it('shows the new amount, not the server text, when the refund changed before confirming', async () => {
  let current = preview;
  fetchMock.mockImplementation((input: RequestInfo | URL) => {
    if (String(input).endsWith('/cancel-preview')) return Promise.resolve(Response.json(current));
    current = { ...preview, refundCents: 0, nonRefundableCents: preview.totalCents };
    return Promise.resolve(
      Response.json({ statusCode: 409, message: 'The refund amount is now 0 cents; preview again' }, { status: 409 }),
    );
  });
  const { user, onCancelled } = mount();

  await user.click(await screen.findByRole('button', { name: 'Cancel reservation' }));
  await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Cancel reservation' }));

  expect(await screen.findByText('Refund amount updated')).toBeInTheDocument();
  expect(screen.queryByText(/refund amount is now/)).not.toBeInTheDocument();
  expect(onCancelled).not.toHaveBeenCalled();
});
