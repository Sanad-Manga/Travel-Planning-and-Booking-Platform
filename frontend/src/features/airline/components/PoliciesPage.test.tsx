import { render, screen } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import { PoliciesPage } from './PoliciesPage';

vi.mock('@/components/AuthProvider', () => ({ useAuth: () => ({ user: { airlineId: 'a1' } }) }));
vi.mock('@/components/ToastProvider', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('@/components/ConfirmProvider', () => ({ useConfirm: () => vi.fn() }));

afterEach(() => vi.unstubAllGlobals());

describe('PoliciesPage (FLT-08, FLT-09)', () => {
  it('starts both forms from the stored policies', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          baggagePolicy: { airlineId: 'a1', extraBagPriceCents: 3050, currency: 'USD', maxExtraBags: 2 },
          cancellationTiers: [{ daysBeforeThreshold: 14, refundPercent: 100 }],
        }),
      ),
    );
    render(
      <SWRConfig value={{ ...swrDefaults, provider: () => new Map() }}>
        <PoliciesPage />
      </SWRConfig>,
    );

    expect(await screen.findByLabelText(/Price of one extra bag/)).toHaveValue('30.50');
    expect(screen.getByLabelText(/Most extra bags/)).toHaveValue('2');
    expect(screen.getByDisplayValue('14')).toBeInTheDocument();
    expect(screen.getByDisplayValue('100')).toBeInTheDocument();
  });
});
