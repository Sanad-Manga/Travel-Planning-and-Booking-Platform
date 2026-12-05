import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HotelPolicies } from '@/api/hotels';
import { ConfirmProvider } from '@/components/ConfirmProvider';
import { ToastProvider } from '@/components/ToastProvider';
import { ApiError } from '@/lib/api';
import { HotelCancellationTiersForm } from './HotelCancellationTiersForm';
import { HotelCheckTimesForm } from './HotelCheckTimesForm';

const api = vi.hoisted(() => ({ update: vi.fn() }));

vi.mock('@/api/hotels', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/hotels')>();
  return { ...actual, updateHotelPolicies: api.update };
});

const policies: HotelPolicies = {
  hotelId: 'hotel-1',
  checkInTime: '14:00',
  checkOutTime: '11:00',
  cancellationTiers: [{ daysBeforeThreshold: 7, refundPercent: 50 }],
};

function wrap(ui: React.ReactNode) {
  return render(
    <ToastProvider>
      <ConfirmProvider>{ui}</ConfirmProvider>
    </ToastProvider>,
  );
}

describe('HotelCheckTimesForm (HTL-09)', () => {
  beforeEach(() => {
    api.update.mockReset();
    api.update.mockResolvedValue({ ...policies, checkInTime: '15:00' });
  });

  it('saves only the two times and reports the saved values to the caller', async () => {
    const onSaved = vi.fn().mockResolvedValue(undefined);
    wrap(<HotelCheckTimesForm hotelId="hotel-1" policies={policies} onSaved={onSaved} />);

    const checkIn = screen.getByLabelText(/standard check-in time/i);
    await userEvent.clear(checkIn);
    await userEvent.type(checkIn, '15:00');
    await userEvent.click(screen.getByRole('button', { name: 'Save times' }));

    await waitFor(() => expect(api.update).toHaveBeenCalledWith('hotel-1', { checkInTime: '15:00', checkOutTime: '11:00' }));
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({ checkInTime: '15:00' }));
  });

  it('shows a missing time next to its field without sending the request', async () => {
    wrap(<HotelCheckTimesForm hotelId="hotel-1" policies={policies} onSaved={vi.fn()} />);

    // A time input never holds "9:00" (browsers and jsdom sanitise it to ""), so clearing the field is the case to test.
    const checkOut = screen.getByLabelText(/standard check-out time/i);
    await userEvent.clear(checkOut);
    await userEvent.click(screen.getByRole('button', { name: 'Save times' }));

    expect(await screen.findByText('Enter the check-out time.')).toBeInTheDocument();
    expect(api.update).not.toHaveBeenCalled();
  });

  it('shows a server field error from details[] on the matching field', async () => {
    api.update.mockRejectedValue(
      new ApiError(400, 'Validation failed', [{ field: 'checkOutTime', message: 'checkOutTime must be a time in 24-hour HH:mm format, for example 11:00' }]),
    );
    wrap(<HotelCheckTimesForm hotelId="hotel-1" policies={policies} onSaved={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Save times' }));

    expect(await screen.findByText(/checkOutTime must be a time in 24-hour HH:mm format/)).toBeInTheDocument();
  });
});

describe('HotelCancellationTiersForm (HTL-10)', () => {
  beforeEach(() => {
    api.update.mockReset();
    api.update.mockResolvedValue(policies);
  });

  it('blocks two tiers with the same number of days before the request is sent', async () => {
    wrap(<HotelCancellationTiersForm hotelId="hotel-1" tiers={policies.cancellationTiers} onSaved={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Add a tier' }));
    const days = screen.getByLabelText('Tier 2: days before check-in');
    const percent = screen.getByLabelText('Tier 2: refund percent');
    await userEvent.type(days, '7');
    await userEvent.type(percent, '20');
    await userEvent.click(screen.getByRole('button', { name: 'Save tiers' }));

    expect(await screen.findByText(/Row 1 already uses 7 days/)).toBeInTheDocument();
    expect(api.update).not.toHaveBeenCalled();
  });

  it('saves the tier list only, sorted largest threshold first', async () => {
    wrap(<HotelCancellationTiersForm hotelId="hotel-1" tiers={policies.cancellationTiers} onSaved={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Add a tier' }));
    await userEvent.type(screen.getByLabelText('Tier 2: days before check-in'), '14');
    await userEvent.type(screen.getByLabelText('Tier 2: refund percent'), '100');
    await userEvent.click(screen.getByRole('button', { name: 'Save tiers' }));

    await waitFor(() =>
      expect(api.update).toHaveBeenCalledWith('hotel-1', {
        cancellationTiers: [
          { daysBeforeThreshold: 14, refundPercent: 100 },
          { daysBeforeThreshold: 7, refundPercent: 50 },
        ],
      }),
    );
  });

  it('maps a server error on a sorted threshold back to the row the user typed', async () => {
    const details = [{ field: 'cancellationTiers.0.daysBeforeThreshold', message: 'Server says no' }];
    // The body carries details too: toFriendlyError reads field errors from body, as it does for a real response.
    api.update.mockRejectedValue(new ApiError(400, 'Validation failed', details, null, { message: 'Validation failed', details }));
    wrap(<HotelCancellationTiersForm hotelId="hotel-1" tiers={policies.cancellationTiers} onSaved={vi.fn()} />);

    // The typed row 2 (14 days) is first after sorting, so the server's index 0 belongs to it, not to row 1 (7 days).
    await userEvent.click(screen.getByRole('button', { name: 'Add a tier' }));
    await userEvent.type(screen.getByLabelText('Tier 2: days before check-in'), '14');
    await userEvent.type(screen.getByLabelText('Tier 2: refund percent'), '100');
    await userEvent.click(screen.getByRole('button', { name: 'Save tiers' }));

    expect(await screen.findByText('Server says no')).toBeInTheDocument();
    expect(screen.getByLabelText('Tier 2: days before check-in')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Tier 1: days before check-in')).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('sends an empty tier list when the user confirms the no-refund warning', async () => {
    wrap(<HotelCancellationTiersForm hotelId="hotel-1" tiers={policies.cancellationTiers} onSaved={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Remove tier 1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save tiers' }));
    const dialog = await screen.findByRole('alertdialog');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Save with no refunds' }));

    await waitFor(() => expect(api.update).toHaveBeenCalledWith('hotel-1', { cancellationTiers: [] }));
  });

  it('asks before saving an empty list, which refunds nothing', async () => {
    wrap(<HotelCancellationTiersForm hotelId="hotel-1" tiers={policies.cancellationTiers} onSaved={vi.fn()} />);

    await userEvent.click(screen.getByRole('button', { name: 'Remove tier 1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save tiers' }));

    const dialog = await screen.findByRole('alertdialog');
    expect(api.update).not.toHaveBeenCalled();
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(api.update).not.toHaveBeenCalled();
  });
});
