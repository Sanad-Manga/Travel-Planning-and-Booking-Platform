'use client';

import { useState } from 'react';
import { Alert } from '@/components/Alert';
import { useConfirm } from '@/components/ConfirmProvider';
import { toFriendlyError } from '@/lib/apiError';
import { formatMoney } from '@/lib/formatMoney';
import { cancelFlight, type FlightCancellation } from '../api';

/** FLT-06: cancel a flight. Every booking is cancelled and refunded in full, so it asks first and then shows the outcome. */
export function CancelFlightPanel({ flightId, flightNumber, currency, onCancelled }: { flightId: string; flightNumber: string; currency: string; onCancelled: () => void }) {
  const confirm = useConfirm();
  const [result, setResult] = useState<FlightCancellation | null>(null);
  const [error, setError] = useState<ReturnType<typeof toFriendlyError> | null>(null);

  async function run() {
    setError(null);
    try {
      const ok = await confirm({
        title: `Cancel flight ${flightNumber}?`,
        message: 'Every confirmed booking will be cancelled and refunded in full, unpaid holds are released and passengers are notified. This cannot be undone.',
        confirmLabel: 'Cancel flight',
        cancelLabel: 'Keep flight',
        destructive: true,
        onConfirm: async () => {
          setResult(await cancelFlight(flightId));
        },
      });
      if (ok) onCancelled();
    } catch (failure) {
      setError(toFriendlyError(failure));
    }
  }

  return (
    <div>
      {error ? (
        <Alert variant="error" hint={error.hint} onRetry={error.retryable ? () => void run() : undefined}>
          {error.message}
        </Alert>
      ) : null}
      {result ? (
        <Alert variant={result.complete ? 'success' : 'warning'} title="Flight cancelled">
          {result.bookingsCancelled} bookings cancelled, {result.holdsReleased} holds released, {formatMoney(result.refundedCents, currency)} refunded to {result.refundsIssued} passengers.
          {result.complete ? '' : ' Some refunds are still being processed.'}
        </Alert>
      ) : (
        <button type="button" className="btn btn-danger" onClick={() => void run()}>
          Cancel this flight
        </button>
      )}
    </div>
  );
}
