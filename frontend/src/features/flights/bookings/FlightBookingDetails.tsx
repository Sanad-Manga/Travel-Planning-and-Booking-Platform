'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  findFlightBookingInPages,
  type FlightBookingCancellation,
  flightBookingKey,
  listFlightBookings,
  type FlightBookingDetails as FlightBookingSummary,
  type FlightBookingListItem,
} from '@/api/flightBookings';
import { useApi } from '@/api/useApi';
import { Alert } from '@/components/Alert';
import { Countdown } from '@/components/Countdown';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { StatusBadge } from '@/components/StatusBadge';
import { ApiError } from '@/lib/api';
import { toFriendlyError } from '@/lib/apiError';
import { formatMoney } from '@/lib/formatMoney';
import { FlightETicketDownload } from './FlightETicketDownload';
import { FlightBookingItinerary } from './FlightBookingItinerary';
import { FlightBookingSeatSelection } from './FlightBookingSeatSelection';
import { FlightBookingCancellation as FlightBookingCancellationPanel } from './FlightBookingCancellation';
import styles from './flight-bookings.module.css';

type ClosedBookingLookup = { status: 'idle' | 'loading' | 'missing' } |
  { status: 'found'; booking: FlightBookingListItem } |
  { status: 'error'; error: unknown };

function isSummary(booking: FlightBookingSummary | FlightBookingListItem): booking is FlightBookingSummary {
  return 'holdExpiresAt' in booking;
}

function isConflict(error: unknown): error is ApiError {
  return error instanceof ApiError && error.statusCode === 409;
}

export interface FlightBookingDetailsProps {
  id: string;
  initialBooking?: FlightBookingSummary | FlightBookingListItem;
}

export function FlightBookingDetails({ id, initialBooking }: FlightBookingDetailsProps) {
  const initialClosed = initialBooking && !isSummary(initialBooking) ? initialBooking : undefined;
  const initialSummary = initialBooking && isSummary(initialBooking) ? initialBooking : undefined;
  const [closedLookup, setClosedLookup] = useState<ClosedBookingLookup>({ status: 'idle' });
  const [lookupAttempt, setLookupAttempt] = useState(0);
  const [expiredHold, setExpiredHold] = useState<string | null>(null);
  const [cancellationStatus, setCancellationStatus] = useState<'CANCELLED' | null>(null);
  const [cancellationResult, setCancellationResult] = useState<FlightBookingCancellation | null>(null);
  const detail = useApi<FlightBookingSummary>(
    initialClosed ? null : flightBookingKey(id),
    {
      ...(initialSummary ? { fallbackData: initialSummary, revalidateOnMount: false } : {}),
      refreshInterval: (latest) => {
        if (latest?.status !== 'PENDING_PAYMENT' || !latest.holdExpiresAt) return 0;
        const remaining = Date.parse(latest.holdExpiresAt) - Date.now();
        return Number.isFinite(remaining) && remaining > 0 ? Math.min(5000, remaining) : 0;
      },
    },
  );

  useEffect(() => {
    if (initialClosed || !isConflict(detail.error)) return;
    let active = true;
    void findFlightBookingInPages(id, (page) => listFlightBookings({ page, limit: 50 }))
      .then((booking) => {
        if (active) setClosedLookup(booking ? { status: 'found', booking } : { status: 'missing' });
      })
      .catch((error: unknown) => {
        if (active) setClosedLookup({ status: 'error', error });
      });
    return () => {
      active = false;
    };
  }, [detail.error, id, initialClosed, lookupAttempt]);

  const booking = initialClosed ?? (isConflict(detail.error) ? undefined : detail.data);
  const closedBooking = initialClosed ?? (closedLookup.status === 'found' ? closedLookup.booking : undefined);
  const showingBooking = closedBooking ?? booking;
  const lookupPending = isConflict(detail.error) && (closedLookup.status === 'idle' || closedLookup.status === 'loading');
  const error = closedLookup.status === 'error' ? closedLookup.error : detail.error;
  const friendly = error ? toFriendlyError(error) : null;
  const isMissing = detail.error instanceof ApiError && detail.error.statusCode === 404;
  const baggageFeeCents = showingBooking
    ? 'baggageFeeCents' in showingBooking
      ? showingBooking.baggageFeeCents
      : showingBooking.segments.reduce((total, segment) => total + segment.baggageFeeCents, 0)
    : 0;
  const hasSummary = Boolean(showingBooking && isSummary(showingBooking));
  const summaryForSeatSelection = showingBooking && isSummary(showingBooking) ? showingBooking : undefined;
  const holdExpiresAt = showingBooking && isSummary(showingBooking) ? showingBooking.holdExpiresAt : null;
  const hasOpenHold = Boolean(
    showingBooking?.status === 'PENDING_PAYMENT' &&
    holdExpiresAt &&
    Number.isFinite(Date.parse(holdExpiresAt)) &&
    expiredHold !== holdExpiresAt,
  );
  const status = cancellationStatus ?? showingBooking?.status;
  const refund = cancellationResult
    ? cancellationResult.refund
    : showingBooking && 'refund' in showingBooking
      ? showingBooking.refund
      : undefined;

  function onCancelled(result: FlightBookingCancellation) {
    setCancellationStatus(result.status === 'CANCELLED' ? 'CANCELLED' : null);
    setCancellationResult(result);
    void detail.mutate(
      (current) => current
        ? { ...current, status: result.status, holdExpiresAt: null, refund: result.refund ?? null }
        : current,
      { revalidate: false },
    );
  }

  function onCancellationPendingRefund() {
    setCancellationStatus('CANCELLED');
    void detail.mutate(
      (current) => current ? { ...current, status: 'CANCELLED', holdExpiresAt: null } : current,
      { revalidate: false },
    );
  }

  return (
    <>
      <PageHeader
        title="Flight booking details"
        description="Review the itinerary, passengers, payment status and amounts for this booking."
        action={<Link className="btn" href="/bookings/flights">Back to my bookings</Link>}
      />

      {!showingBooking && (detail.isLoading || lookupPending) ? (
        <div aria-busy="true" aria-label="Flight booking details">
          <Skeleton lines={5} />
          <Skeleton lines={4} />
        </div>
      ) : null}

      {!showingBooking && isMissing ? (
        <EmptyState
          title="Flight booking not found"
          description="It may have been removed, or it may not belong to this account."
          action={{ label: 'Back to my bookings', href: '/bookings/flights' }}
        />
      ) : null}

      {!showingBooking && closedLookup.status === 'missing' ? (
        <EmptyState
          title="Flight booking not found"
          description="It may have been removed, or it may not belong to this account."
          action={{ label: 'Back to my bookings', href: '/bookings/flights' }}
        />
      ) : null}

      {!showingBooking && friendly && !lookupPending && !isMissing && closedLookup.status !== 'missing' ? (
        <Alert
          variant="error"
          title="We couldn’t load this flight booking"
          hint={friendly.hint}
          onRetry={closedLookup.status === 'error'
            ? () => setLookupAttempt((attempt) => attempt + 1)
            : friendly.retryable
              ? () => void detail.mutate()
              : undefined}
        >
          {friendly.message}
        </Alert>
      ) : null}

      {showingBooking && detail.error && !isConflict(detail.error) ? (
        <Alert
          variant="warning"
          title="Booking details may be out of date"
          hint={toFriendlyError(detail.error).hint}
          onRetry={() => void detail.mutate()}
        >
          We couldn’t refresh the current booking status.
        </Alert>
      ) : null}

      {showingBooking ? (
        <div className={styles.list}>
          <section className={`card ${styles.bookingCard}`} aria-labelledby="booking-status-title">
            <div className={styles.bookingHeader}>
              <h2 id="booking-status-title">Booking status</h2>
              <StatusBadge status={status ?? showingBooking.status} />
            </div>
            <p>
              Reference: <strong>{showingBooking.bookingReference ?? (status === 'PENDING_PAYMENT' ? 'Available after payment' : 'Not available')}</strong>
            </p>

            {status === 'PENDING_PAYMENT' ? (
              hasOpenHold ? (
                <Alert variant="info" title="Payment is awaiting confirmation">
                  <p>
                    <Countdown
                      expiresAt={holdExpiresAt}
                      onExpire={() => {
                        setExpiredHold(holdExpiresAt);
                        void detail.mutate();
                      }}
                    />
                  </p>
                  <Link className="btn btn-primary" href={`/checkout/flight/${encodeURIComponent(id)}`}>Pay now</Link>
                </Alert>
              ) : (
                <Alert variant="warning" title="Payment time has run out">
                  {holdExpiresAt ? (
                    <>
                      <p>We are checking whether the booking has expired.</p>
                      <p>
                        <Countdown
                          expiresAt={holdExpiresAt}
                          onExpire={() => {
                            setExpiredHold(holdExpiresAt);
                            void detail.mutate();
                          }}
                        />
                      </p>
                    </>
                  ) : 'The payment deadline is unavailable, so payment cannot be started from this page.'}
                  <button className="btn btn-sm" type="button" onClick={() => void detail.mutate()}>Refresh status</button>
                </Alert>
              )
            ) : null}

            {status === 'CONFIRMED' ? (
              <Alert variant="success" title="Your flight booking is confirmed">
                {showingBooking.bookingReference
                  ? `Your booking reference is ${showingBooking.bookingReference}.`
                  : 'This older confirmed booking has no reference on record.'}
              </Alert>
            ) : null}

            {status === 'EXPIRED' ? (
              <Alert variant="warning" title="Payment window expired">
                The booking was not paid before the hold expired. Its held seats have been released.
              </Alert>
            ) : null}

            {status === 'CANCELLED' ? (
              <Alert variant="warning" title="This booking was cancelled">
                The booking is cancelled and is no longer active.
              </Alert>
            ) : null}

            {status === 'COMPLETED' ? (
              <Alert variant="info" title="This trip is complete">
                The flight booking has been completed.
              </Alert>
            ) : null}

            {status === 'CONFIRMED' && showingBooking.bookingReference ? (
              <div className={styles.actions}>
                <FlightETicketDownload id={id} bookingReference={showingBooking.bookingReference} />
              </div>
            ) : null}
          </section>

          <FlightBookingCancellationPanel
            id={id}
            bookingStatus={status ?? showingBooking.status}
            roundTrip={showingBooking.segments.length > 1}
            refundDueCents={'refundDueCents' in showingBooking ? showingBooking.refundDueCents : undefined}
            onCancelled={onCancelled}
            onCancellationPendingRefund={onCancellationPendingRefund}
          />

          <section className={`card ${styles.bookingCard}`} aria-labelledby="itinerary-title">
            <h2 id="itinerary-title">Itinerary</h2>
            <FlightBookingItinerary segments={showingBooking.segments} currency={showingBooking.currency} />
          </section>

          {status === 'CONFIRMED' && summaryForSeatSelection ? (
            <FlightBookingSeatSelection
              id={id}
              segments={summaryForSeatSelection.segments}
              passengers={summaryForSeatSelection.passengers}
              seatSelections={summaryForSeatSelection.seatSelections ?? []}
              onSelectionUpdated={(seatSelections) => {
                void detail.mutate(
                  (current) => current ? { ...current, seatSelections } : current,
                  { revalidate: false },
                );
              }}
            />
          ) : null}

          <section className={`card ${styles.bookingCard}`} aria-labelledby="passengers-title">
            <h2 id="passengers-title">Passengers</h2>
            {showingBooking.passengers.length > 0 ? (
              <ul className={styles.passengers}>
                {showingBooking.passengers.map((passenger, index) => (
                  <li className={styles.passenger} key={`${passenger.fullName}:${index}`}>
                    <h3>{passenger.fullName}</h3>
                    <p>{passenger.passengerType.toLowerCase()}</p>
                    {summaryForSeatSelection?.seatSelections
                      ?.filter((selection) => selection.passengerIndex === index)
                      .map((selection) => {
                        const selectedSegment = summaryForSeatSelection.segments.find(
                          (segment) => segment.flightId === selection.flightId,
                        );
                        return (
                          <p className={styles.seatAssignment} key={selection.flightId}>
                            Seat{selectedSegment ? ` on ${selectedSegment.flight.flightNumber}` : ''}: {selection.seat}
                          </p>
                        );
                      })}
                    <p>
                      {passenger.extraBags.length
                        ? `${passenger.extraBags.length} extra ${passenger.extraBags.length === 1 ? 'bag' : 'bags'} (${passenger.extraBags.map((bag) => `${bag.weightKg} kg`).join(', ')})`
                        : 'No extra bags'}
                    </p>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.muted}>Passenger details are unavailable for this booking.</p>
            )}
          </section>

          <section className={`card ${styles.bookingCard}`} aria-labelledby="amounts-title">
            <h2 id="amounts-title">Amounts</h2>
            <dl className={styles.amounts}>
              <div>
                <dt>Extra baggage</dt>
                <dd>{formatMoney(baggageFeeCents, showingBooking.currency)}</dd>
              </div>
              <div className={styles.total}>
                <dt>Total</dt>
                <dd>{formatMoney(showingBooking.totalCents, showingBooking.currency)}</dd>
              </div>
            </dl>
            {refund ? (
              <p>
                Refund: <StatusBadge status={refund.status} /> {formatMoney(refund.amountCents, refund.currency)}
              </p>
            ) : null}
            {showingBooking.status === 'CONFIRMED' && !refund && hasSummary ? (
              <p className={styles.muted}>No refund has been recorded for this booking.</p>
            ) : null}
          </section>
        </div>
      ) : null}
    </>
  );
}
