import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '@/lib/api';
import { setBaggagePolicy, setCancellationPolicy } from '../api';
import { BaggagePolicyForm } from './BaggagePolicyForm';
import { CancellationPolicyPanel } from './CancellationPolicyPanel';

vi.mock('../api', () => ({ setBaggagePolicy: vi.fn(), setCancellationPolicy: vi.fn() }));
vi.mock('@/components/ToastProvider', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
const confirmMock = vi.fn();
vi.mock('@/components/ConfirmProvider', () => ({ useConfirm: () => confirmMock }));

beforeEach(() => {
  vi.mocked(setBaggagePolicy).mockReset();
  vi.mocked(setCancellationPolicy).mockReset();
  confirmMock.mockReset();
});

describe('BaggagePolicyForm (FLT-08)', () => {
  it('sends the price as integer cents and shows what was saved', async () => {
    vi.mocked(setBaggagePolicy).mockResolvedValue({ airlineId: 'a1', extraBagPriceCents: 3050, currency: 'USD', maxExtraBags: 2 } as never);
    const user = userEvent.setup();
    render(<BaggagePolicyForm airlineId="a1" />);
    await user.type(screen.getByLabelText(/Price of one extra bag/), '30.50');
    await user.type(screen.getByLabelText(/Most extra bags/), '2');
    await user.click(screen.getByRole('button', { name: 'Save baggage policy' }));
    await waitFor(() => expect(setBaggagePolicy).toHaveBeenCalledWith('a1', { extraBagPriceCents: 3050, maxExtraBags: 2 }));
    expect(await screen.findByText(/up to 2 extra bags per passenger at \$30.50 each/)).toBeInTheDocument();
  });

  it('warns that saving replaces the stored policy', () => {
    render(<BaggagePolicyForm airlineId="a1" />);
    expect(screen.getByText(/replaces your whole current baggage policy/)).toBeInTheDocument();
  });

  it('shows empty-field problems without calling the backend, and a server field error on its field', async () => {
    const user = userEvent.setup();
    render(<BaggagePolicyForm airlineId="a1" />);
    await user.click(screen.getByRole('button', { name: 'Save baggage policy' }));
    expect(await screen.findByText(/price of one extra bag above zero/)).toBeInTheDocument();
    expect(setBaggagePolicy).not.toHaveBeenCalled();

    const details = [{ field: 'maxExtraBags', message: 'Too many extra bags.' }];
    vi.mocked(setBaggagePolicy).mockRejectedValue(new ApiError(400, 'Bad Request', details, undefined, { statusCode: 400, message: 'Bad Request', details }));
    await user.type(screen.getByLabelText(/Price of one extra bag/), '30');
    await user.type(screen.getByLabelText(/Most extra bags/), '99');
    await user.click(screen.getByRole('button', { name: 'Save baggage policy' }));
    expect(await screen.findByText('Too many extra bags.')).toBeInTheDocument();
  });
});

describe('CancellationPolicyPanel (FLT-09)', () => {
  it('asks before saving a policy with no refunds, and does not save when declined', async () => {
    confirmMock.mockResolvedValue(false);
    render(<CancellationPolicyPanel airlineId="a1" />);
    await userEvent.click(screen.getByRole('button', { name: 'Save tiers' }));
    await waitFor(() => expect(confirmMock).toHaveBeenCalled());
    expect(setCancellationPolicy).not.toHaveBeenCalled();
  });

  it('saves the tiers the moderator typed and shows them back', async () => {
    vi.mocked(setCancellationPolicy).mockResolvedValue({ airlineId: 'a1', cancellationTiers: [{ daysBeforeThreshold: 7, refundPercent: 50 }] } as never);
    const user = userEvent.setup();
    render(<CancellationPolicyPanel airlineId="a1" />);
    await user.click(screen.getByRole('button', { name: /Add/ }));
    await user.type(screen.getByLabelText(/days/i), '7');
    await user.type(screen.getByLabelText(/percent|refund/i), '50');
    await user.click(screen.getByRole('button', { name: 'Save tiers' }));
    await waitFor(() => expect(setCancellationPolicy).toHaveBeenCalledWith('a1', [{ daysBeforeThreshold: 7, refundPercent: 50 }]));
    expect(confirmMock).not.toHaveBeenCalled();
  });
});
