import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FlightBookingCancellation } from '@/api/flightBookings';
import { ConfirmProvider } from '@/components/ConfirmProvider';
import {
  flightBookingCancellationPreview,
  flightBookingCancellationResult,
} from './flightBookingTestData';
import { FlightBookingCancellation as FlightBookingCancellationPanel } from './FlightBookingCancellation';

const fetchMock = vi.fn();

function mount(onCancelled = vi.fn(), onCancellationPendingRefund = vi.fn()) {
  const user = userEvent.setup();
  render(
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0, revalidateOnFocus: false, shouldRetryOnError: false }}>
      <ConfirmProvider>
        <FlightBookingCancellationPanel
          id="booking-1"
          bookingStatus="CONFIRMED"
          onCancelled={onCancelled}
          onCancellationPendingRefund={onCancellationPendingRefund}
        />
      </ConfirmProvider>
    </SWRConfig>,
  );
  return { user, onCancelled, onCancellationPendingRefund };
}

function response(data: unknown, status = 200): Promise<Response> {
  return Promise.resolve(Response.json(data, { status }));
}

function requestBody(callIndex: number): unknown {
  const init = fetchMock.mock.calls[callIndex]?.[1] as RequestInit | undefined;
  return JSON.parse(String(init?.body));
}

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('FlightBookingCancellation (FLT-26)', () => {
  it('previews the tier, confirms with the exact displayed cents, and reports the refund result', async () => {
    fetchMock.mockImplementation((_input: RequestInfo | URL, init?: RequestInit) => (
      response(init?.body === JSON.stringify({ confirm: false })
        ? flightBookingCancellationPreview
        : flightBookingCancellationResult)
    ));
    const { user, onCancelled } = mount();

    expect(await screen.findByText(/The airline’s tier for departures at least 7 days away applies 50% refund/)).toBeInTheDocument();
    expect(screen.getAllByText('$240.00')).toHaveLength(2);
    expect(requestBody(0)).toEqual({ confirm: false });

    await user.click(screen.getByRole('button', { name: 'Cancel flight booking' }));
    const dialog = screen.getByRole('alertdialog', { name: 'Cancel this flight booking?' });
    expect(within(dialog).getByText(/You will receive \$240\.00/)).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel flight booking' }));

    expect(await screen.findByText('Flight booking cancelled')).toBeInTheDocument();
    expect(screen.getByText(/Refund: \$240\.00/)).toBeInTheDocument();
    expect(requestBody(1)).toEqual({ confirm: true, expectedRefundAmountCents: 24000 });
    expect(onCancelled).toHaveBeenCalledWith(flightBookingCancellationResult);
  });

  it('refreshes and presents the new preview after the refund amount changes', async () => {
    const updatedPreview: FlightBookingCancellation = {
      ...flightBookingCancellationPreview,
      refundAmountCents: 12000,
      refundPercent: 25,
      appliedTier: { daysBeforeThreshold: 7, refundPercent: 25 },
    };
    fetchMock
      .mockImplementationOnce(() => response(flightBookingCancellationPreview))
      .mockImplementationOnce(() => response({ message: 'The refund amount has changed' }, 409))
      .mockImplementationOnce(() => response(updatedPreview))
      .mockImplementationOnce(() => response({
        ...flightBookingCancellationResult,
        refundAmountCents: 12000,
        refundPercent: 25,
        refund: flightBookingCancellationResult.refund
          ? { ...flightBookingCancellationResult.refund, amountCents: 12000 }
          : null,
      }));
    const { user } = mount();

    await screen.findAllByText('$240.00');
    await user.click(screen.getByRole('button', { name: 'Cancel flight booking' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel flight booking' }));

    expect(await screen.findByText('Refund amount updated')).toBeInTheDocument();
    expect(await screen.findByText(/Estimated refund/)).toBeInTheDocument();
    expect(screen.getByText('$120.00')).toBeInTheDocument();
    expect(requestBody(1)).toEqual({ confirm: true, expectedRefundAmountCents: 24000 });

    await user.click(screen.getByRole('button', { name: 'Cancel flight booking' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel flight booking' }));
    expect(await screen.findByText('Flight booking cancelled')).toBeInTheDocument();
    expect(requestBody(3)).toEqual({ confirm: true, expectedRefundAmountCents: 12000 });
  });

  it('shows a no-refund outcome when the airline tier returns zero', async () => {
    const noRefundPreview = {
      ...flightBookingCancellationPreview,
      refundAmountCents: 0,
      refundPercent: 0,
      appliedTier: null,
    };
    fetchMock
      .mockImplementationOnce(() => response(noRefundPreview))
      .mockImplementationOnce(() => response({
        ...noRefundPreview,
        status: 'CANCELLED',
        cancelled: true,
        refund: null,
      }));
    const { user } = mount();

    expect(await screen.findByText(/No airline cancellation tier applies/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel flight booking' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel flight booking' }));
    expect(await screen.findByText('No refund applies under the airline’s cancellation tiers.')).toBeInTheDocument();
    expect(requestBody(1)).toEqual({ confirm: true, expectedRefundAmountCents: 0 });
  });

  it('surfaces an ineligible preview without offering confirmation', async () => {
    fetchMock.mockImplementationOnce(() => response({ message: 'The outbound flight has departed' }, 409));
    mount();

    expect(await screen.findByText('The outbound flight has departed')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Cancel flight booking' })).not.toBeInTheDocument();
  });

  it('allows a safe refund retry with the originally confirmed amount after a 503', async () => {
    fetchMock
      .mockImplementationOnce(() => response(flightBookingCancellationPreview))
      .mockImplementationOnce(() => response({ message: 'Refund service unavailable' }, 503))
      .mockImplementationOnce(() => response(flightBookingCancellationResult));
    const { user, onCancelled, onCancellationPendingRefund } = mount();

    await screen.findByText(/Estimated refund/);
    await user.click(screen.getByRole('button', { name: 'Cancel flight booking' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancel flight booking' }));
    expect(await screen.findByText(/booking was cancelled and its seats were released/)).toBeInTheDocument();
    expect(onCancellationPendingRefund).toHaveBeenCalledOnce();

    await user.click(screen.getByRole('button', { name: 'Retry refund' }));
    expect(await screen.findByText('Flight booking cancelled')).toBeInTheDocument();
    expect(requestBody(2)).toEqual({ confirm: true, expectedRefundAmountCents: 24000 });
    expect(onCancelled).toHaveBeenCalledWith(flightBookingCancellationResult);
  });

  it('still offers the refund retry after a reload, with the recorded amount', async () => {
    fetchMock.mockImplementation(() => response(flightBookingCancellationResult));
    const user = userEvent.setup();
    render(
      <ConfirmProvider>
        <FlightBookingCancellationPanel
          id="booking-1"
          bookingStatus="CANCELLED"
          refundDueCents={12750}
          onCancelled={vi.fn()}
          onCancellationPendingRefund={vi.fn()}
        />
      </ConfirmProvider>,
    );

    await user.click(screen.getByRole('button', { name: 'Retry refund' }));

    expect(await screen.findByText('Flight booking cancelled')).toBeInTheDocument();
    expect(requestBody(0)).toEqual({ confirm: true, expectedRefundAmountCents: 12750 });
  });
});
