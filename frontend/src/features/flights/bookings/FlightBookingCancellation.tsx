'use client';

import { useState } from 'react';
import useSWR from 'swr';
import {
  cancelFlightBooking,
  flightBookingCancellationKey,
  previewFlightBookingCancellation,
  type FlightBookingCancellation as FlightBookingCancellationResponse,
} from '@/api/flightBookings';
import { Alert } from '@/components/Alert';
import { useConfirm } from '@/components/ConfirmProvider';
import { Spinner } from '@/components/Spinner';
import { StatusBadge } from '@/components/StatusBadge';
import { ApiError } from '@/lib/api';
import { toFriendlyError, type FriendlyError } from '@/lib/apiError';
import { formatMoney } from '@/lib/formatMoney';
import styles from './flight-bookings.module.css';

function daysBeforeDeparture(days: number): string {
  const formatted = new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(days);
  return `${formatted} ${days === 1 ? 'day' : 'days'}`;
}

function cancellationReason(preview: FlightBookingCancellationResponse): string {
  const days = daysBeforeDeparture(preview.daysBefore);
  if (!preview.appliedTier) {
    return `No airline cancellation tier applies ${days} before departure, so this booking has no refund.`;
  }
  return `The airline’s tier for departures at least ${daysBeforeDeparture(preview.appliedTier.daysBeforeThreshold)} away applies ${preview.refundPercent}% refund. Departure is in ${days}.`;
}

function refundFailure(): FriendlyError {
  return {
    message: 'Your booking was cancelled and its seats were released, but the refund could not be issued.',
    hint: 'Retry to complete the refund. The original amount will be used.',
    fieldErrors: {},
    retryable: true,
    status: 503,
  };
}

export function FlightBookingCancellation({
  id,
  bookingStatus,
  roundTrip = false,
  onCancelled,
  onCancellationPendingRefund,
  refundDueCents,
}: {
  id: string;
  bookingStatus: FlightBookingCancellationResponse['status'];
  roundTrip?: boolean;
  onCancelled: (result: FlightBookingCancellationResponse) => void;
  onCancellationPendingRefund: () => void;
  /** Set when the loaded booking is cancelled and its refund was never issued. */
  refundDueCents?: number;
}) {
  const due = (refundDueCents ?? 0) > 0 ? (refundDueCents as number) : null;
  const confirm = useConfirm();
  const [result, setResult] = useState<FlightBookingCancellationResponse | null>(null);
  const [actionError, setActionError] = useState<FriendlyError | null>(due === null ? null : refundFailure());
  const [amountChanged, setAmountChanged] = useState(false);
  const [previewInvalidated, setPreviewInvalidated] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [canRetryRefund, setCanRetryRefund] = useState(due !== null);
  const [retryAmountCents, setRetryAmountCents] = useState<number | null>(due);
  const [previewRefreshError, setPreviewRefreshError] = useState<FriendlyError | null>(null);
  const canPreview = bookingStatus === 'CONFIRMED' && !result && !canRetryRefund;
  const preview = useSWR<FlightBookingCancellationResponse, ApiError>(
    canPreview ? flightBookingCancellationKey(id) : null,
    () => previewFlightBookingCancellation(id),
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );
  const previewData = previewInvalidated ? undefined : preview.data;
  const previewError = previewRefreshError ?? (preview.error ? toFriendlyError(preview.error) : null);

  async function refreshPreview(): Promise<void> {
    setPreviewInvalidated(true);
    setPreviewRefreshError(null);
    try {
      const currentPreview = await previewFlightBookingCancellation(id);
      await preview.mutate(currentPreview, { revalidate: false });
      setPreviewInvalidated(false);
      setAmountChanged(true);
    } catch (failure) {
      setPreviewRefreshError(toFriendlyError(failure));
    }
  }

  async function submitCancellation(expectedRefundAmountCents: number, refundRetry = false): Promise<void> {
    setActionError(null);
    setIsSubmitting(true);
    try {
      const cancellation = await cancelFlightBooking(id, expectedRefundAmountCents);
      if (!cancellation.cancelled) throw new Error('The flight booking was not cancelled.');
      setCanRetryRefund(false);
      setRetryAmountCents(null);
      setResult(cancellation);
      onCancelled(cancellation);
    } catch (failure) {
      if (failure instanceof ApiError && failure.statusCode === 409) {
        setCanRetryRefund(false);
        setRetryAmountCents(null);
        if (refundRetry) {
          setActionError(toFriendlyError(failure));
        } else {
          await refreshPreview();
        }
      } else if (failure instanceof ApiError && failure.statusCode === 503) {
        setCanRetryRefund(true);
        setRetryAmountCents(expectedRefundAmountCents);
        setActionError(refundFailure());
        onCancellationPendingRefund();
      } else {
        const friendly = toFriendlyError(failure);
        setActionError(friendly);
        if (refundRetry && !friendly.retryable) {
          setCanRetryRefund(false);
          setRetryAmountCents(null);
        }
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  async function requestCancellation(): Promise<void> {
    if (!previewData || isSubmitting) return;
    const previewedAmount = previewData.refundAmountCents;
    await confirm({
      title: 'Cancel this flight booking?',
      message: (
        <p>
          {cancellationReason(previewData)} You will receive{' '}
          {formatMoney(previewedAmount, previewData.currency)} and{' '}
          {formatMoney(previewData.totalCents - previewedAmount, previewData.currency)} will not be refunded.
          {roundTrip ? 'Cancelling a round trip cancels both flights. ' : ''}This cannot be undone.
        </p>
      ),
      confirmLabel: 'Cancel flight booking',
      cancelLabel: 'Keep booking',
      destructive: true,
      onConfirm: () => submitCancellation(previewedAmount),
    });
  }

  async function retryRefund(): Promise<void> {
    if (retryAmountCents === null || isSubmitting) return;
    await submitCancellation(retryAmountCents, true);
  }

  if (bookingStatus !== 'CONFIRMED' && !result && !canRetryRefund && !actionError) return null;

  if (result) {
    return (
      <Alert variant="success" title="Flight booking cancelled">
        <p><StatusBadge status={result.status} /> All booked flight seats have been released.</p>
        {result.refund ? (
          <p>
            Refund: {formatMoney(result.refund.amountCents, result.refund.currency)} ·{' '}
            <StatusBadge status={result.refund.status} />
          </p>
        ) : (
          <p>No refund applies under the airline’s cancellation tiers.</p>
        )}
      </Alert>
    );
  }

  return (
    <section className={`card ${styles.bookingCard}`} aria-labelledby="cancellation-heading">
      <h2 id="cancellation-heading">Cancel flight booking</h2>
      {preview.isLoading || isSubmitting ? (
        <p role="status">
          <Spinner size="sm" label={canRetryRefund ? 'Retrying flight refund' : 'Loading flight refund preview'} />{' '}
          {canRetryRefund ? 'Retrying refund…' : preview.isLoading ? 'Loading refund preview…' : 'Cancelling flight booking…'}
        </p>
      ) : null}
      {amountChanged && !previewInvalidated && previewData ? (
        <Alert variant="info" title="Refund amount updated">
          The refund changed while you were reviewing. Check the updated amount below and confirm again if you still want to cancel.
        </Alert>
      ) : null}
      {previewError ? (
        <Alert
          variant="error"
          title={canRetryRefund ? 'Refund needs another attempt' : 'We couldn’t load the refund preview'}
          hint={previewError.hint}
          onRetry={previewError.retryable && !isSubmitting
            ? canRetryRefund
              ? () => void retryRefund()
              : previewRefreshError
                ? () => void refreshPreview()
                : () => void preview.mutate()
            : undefined}
          retryLabel={canRetryRefund ? 'Retry refund' : 'Try again'}
        >
          {previewError.message}
        </Alert>
      ) : null}
      {actionError && !canRetryRefund ? (
        <Alert
          variant="error"
          hint={actionError.hint}
          onRetry={actionError.retryable && !isSubmitting ? () => void requestCancellation() : undefined}
        >
          {actionError.message}
        </Alert>
      ) : null}
      {canRetryRefund && actionError ? (
        <Alert
          variant="error"
          title="Refund needs another attempt"
          hint={actionError.hint}
          onRetry={!isSubmitting ? () => void retryRefund() : undefined}
          retryLabel="Retry refund"
        >
          {actionError.message}
        </Alert>
      ) : null}
      {previewData && canPreview ? (
        <>
          <p>{cancellationReason(previewData)}</p>
          <dl className={styles.amounts}>
            <div>
              <dt>Booking total</dt>
              <dd>{formatMoney(previewData.totalCents, previewData.currency)}</dd>
            </div>
            <div>
              <dt>Estimated refund</dt>
              <dd><strong>{formatMoney(previewData.refundAmountCents, previewData.currency)}</strong></dd>
            </div>
            <div>
              <dt>Non-refundable amount</dt>
              <dd>{formatMoney(previewData.totalCents - previewData.refundAmountCents, previewData.currency)}</dd>
            </div>
          </dl>
          <button
            type="button"
            className={`btn btn-danger ${styles.cancellationAction}`}
            onClick={() => void requestCancellation()}
            disabled={isSubmitting}
          >
            Cancel flight booking
          </button>
        </>
      ) : null}
    </section>
  );
}
