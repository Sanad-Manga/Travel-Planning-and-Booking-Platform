import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import { RefundStatus } from './RefundStatus';

const reply = (body: object, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));
const refund = (status: string, extra: object = {}) => ({
  id: 'r1',
  bookingType: 'FLIGHT',
  bookingId: 'b1',
  status,
  amountCents: 12500,
  currency: 'USD',
  createdAt: '2026-11-18T10:00:00.000Z',
  ...extra,
});

function renderRefund(refundId = 'r1') {
  return render(
    <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>
      <RefundStatus refundId={refundId} />
    </SWRConfig>,
  );
}

describe('RefundStatus (PAY-03 / SCRUM-181)', () => {
  const fetchMock = vi.fn();
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('shows a loading state first', () => {
    fetchMock.mockImplementation(() => new Promise(() => undefined));
    renderRefund();
    expect(screen.getByText('Loading your refund')).toBeInTheDocument();
  });

  it('reads the refund by its id from the API', async () => {
    fetchMock.mockImplementation(() => reply(refund('REFUNDED')));
    renderRefund('r 1/x');
    await screen.findByText('$125.00 has been refunded.');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/refunds/r%201%2Fx');
  });

  it('shows a refunded amount with the status word', async () => {
    fetchMock.mockImplementation(() => reply(refund('REFUNDED')));
    renderRefund();
    expect(await screen.findByText('Refunded')).toBeInTheDocument();
    expect(screen.getByText('$125.00 has been refunded.')).toBeInTheDocument();
  });

  it('shows a pending refund as pending', async () => {
    fetchMock.mockImplementation(() => reply(refund('PENDING')));
    renderRefund();
    expect(await screen.findByText('Refund pending')).toBeInTheDocument();
    expect(screen.getByText('$125.00 is being refunded.')).toBeInTheDocument();
  });

  it('shows a failed refund as failed, with the amount', async () => {
    fetchMock.mockImplementation(() => reply(refund('FAILED')));
    renderRefund();
    expect(await screen.findByText('Failed')).toBeInTheDocument();
    expect(screen.getByText('The refund of $125.00 did not go through.')).toBeInTheDocument();
  });

  it('formats the amount in the refund currency (JPY has no decimals)', async () => {
    fetchMock.mockImplementation(() => reply(refund('REFUNDED', { amountCents: 50000, currency: 'JPY' })));
    renderRefund();
    expect(await screen.findByText(/¥500 has been refunded\./)).toBeInTheDocument();
  });

  it('shows the reason when the refund has one', async () => {
    fetchMock.mockImplementation(() => reply(refund('REFUNDED', { reason: 'Cancelled per tier 2' })));
    renderRefund();
    expect(await screen.findByText('Reason: Cancelled per tier 2')).toBeInTheDocument();
  });

  it('says a missing refund is not found, with no retry button', async () => {
    fetchMock.mockImplementation(() => reply({ statusCode: 404, message: 'Refund not found' }, 404));
    renderRefund();
    expect(await screen.findByText('Refund not found')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
  });

  it('shows a server failure with a retry that loads the refund again', async () => {
    fetchMock.mockImplementationOnce(() => reply({ statusCode: 503, message: 'Service unavailable' }, 503)).mockImplementation(() => reply(refund('REFUNDED')));
    const user = userEvent.setup();
    renderRefund();
    const alert = await screen.findByRole('alert');
    await user.click(within(alert).getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('$125.00 has been refunded.')).toBeInTheDocument();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
