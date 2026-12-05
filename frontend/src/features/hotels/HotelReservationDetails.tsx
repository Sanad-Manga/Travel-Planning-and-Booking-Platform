'use client';

import Link from 'next/link';
import { useApi } from '@/api/useApi';
import {
  hotelBookingDetailsKey,
  type HotelBookingDetails,
  type HotelCancellationResult,
} from '@/api/hotelBookings';
import { usePollBooking } from '@/api/usePollBooking';
import { Alert } from '@/components/Alert';
import { Countdown } from '@/components/Countdown';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { Spinner } from '@/components/Spinner';
import { StatusBadge } from '@/components/StatusBadge';
import { toFriendlyError } from '@/lib/apiError';
import { formatInZone } from '@/lib/formatInZone';
import { formatMoney } from '@/lib/formatMoney';
import { reviewOfBooking } from '@/api/hotelReviews';
import { HotelReservationCancellation } from './HotelReservationCancellation';
import { HotelStayReview } from './review/HotelStayReview';
import styles from './hotel-reservations.module.css';

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return count === 1 ? singular : pluralForm;
}

export function HotelReservationDetails({
  id,
  initialBooking,
}: {
  id: string;
  initialBooking?: HotelBookingDetails;
}) {
  const key = hotelBookingDetailsKey(id);
  const detail = useApi<HotelBookingDetails>(
    key,
    initialBooking ? { fallbackData: initialBooking } : undefined,
  );
  const polled = usePollBooking('hotel', id);
  const booking = detail.data;
  const polledStatus =
    polled.phase === 'expired' && polled.booking?.status === 'PENDING_PAYMENT'
      ? 'EXPIRED'
      : polled.booking?.status;
  const currentStatus =
    polled.phase === 'unavailable'
      ? booking?.status === 'PENDING_PAYMENT'
        ? undefined
        : booking?.status
      : polledStatus ?? booking?.status;
  const bookingReference = polled.booking?.bookingReference ?? booking?.bookingReference;
  const holdExpiresAt = polled.booking?.holdExpiresAt ?? booking?.holdExpiresAt;
  const canPay = currentStatus === 'PENDING_PAYMENT' && polled.phase !== 'unavailable';
  const friendly = detail.error ? toFriendlyError(detail.error) : null;

  function onCancelled(result: HotelCancellationResult) {
    void detail.mutate(
      (current) =>
        current
          ? {
              ...current,
              status: result.booking.status,
              group: 'CANCELLED',
              holdExpiresAt: null,
              bookingReference: result.booking.bookingReference,
              refund: result.refund
                ? { status: result.refund.status, amountCents: result.refund.amountCents }
                : null,
            }
          : current,
      { revalidate: false },
    );
  }

  function onCancellationPendingRefund() {
    void detail.mutate(
      (current) =>
        current
          ? {
              ...current,
              status: 'CANCELLED',
              group: 'CANCELLED',
              holdExpiresAt: null,
            }
          : current,
      { revalidate: false },
    );
  }

  if (!booking && detail.isLoading) {
    return (
      <div className={`page ${styles.page}`} aria-busy="true">
        <PageHeader title="Hotel reservation" description="Loading your reservation details." />
        <p role="status">
          <Spinner size="sm" label="Loading reservation details" /> Loading reservation…
        </p>
        <section className={`card ${styles.reservationCard}`}>
          <Skeleton lines={6} />
        </section>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className={`page ${styles.page}`}>
        <PageHeader title="Hotel reservation" description="Your reservation details could not be loaded." />
        <Alert
          variant="error"
          title="We couldn’t load this reservation"
          hint={friendly?.hint}
          onRetry={() => void detail.mutate()}
        >
          {friendly?.message ?? 'The reservation details are unavailable right now.'}
        </Alert>
        <Link href="/bookings/hotels">Back to hotel reservations</Link>
      </div>
    );
  }

  const checkoutHref = `/checkout/hotel/${encodeURIComponent(booking.id)}`;

  return (
    <div className={`page ${styles.page}`}>
      <PageHeader
        title={booking.hotel.name}
        description={`Reservation details · ${booking.bookingReference ?? `ID ${booking.id}`}`}
        action={<Link className="btn" href="/bookings/hotels">All hotel reservations</Link>}
      />

      {friendly && polled.phase !== 'unavailable' ? (
        <Alert
          variant="error"
          title="Reservation status may be out of date"
          hint={friendly.hint}
          onRetry={polled.refresh}
        >
          {friendly.message}
        </Alert>
      ) : null}

      {canPay ? (
        <Alert
          variant={polled.phase === 'timeout' ? 'warning' : 'info'}
          title={polled.phase === 'timeout' ? 'Still waiting for confirmation' : 'Payment is pending'}
          hint={polled.phase === 'timeout' ? 'Refresh to check the latest reservation status.' : undefined}
          onRetry={polled.phase === 'timeout' ? polled.refresh : undefined}
          retryLabel="Refresh status"
        >
          <p>
            <StatusBadge status={currentStatus} /> Complete payment before the room hold expires.
          </p>
          {holdExpiresAt ? (
            <p>
              <Countdown expiresAt={holdExpiresAt} onExpire={polled.refresh} />
            </p>
          ) : (
            <p>The payment hold expiry is unavailable. Refresh the reservation before continuing.</p>
          )}
          {holdExpiresAt ? <Link className="btn btn-primary" href={checkoutHref}>Pay</Link> : null}
        </Alert>
      ) : null}

      {currentStatus === 'CONFIRMED' || currentStatus === 'COMPLETED' ? (
        <Alert variant="success" title="Your hotel reservation is confirmed">
          <p>
            <StatusBadge status={currentStatus} /> Booking reference:{' '}
            <strong>{bookingReference ?? '—'}</strong>
          </p>
          <p>Your confirmation is also available in your in-app notifications.</p>
        </Alert>
      ) : null}

      {currentStatus === 'EXPIRED' ? (
        <Alert variant="warning" title="This reservation has expired">
          <p><StatusBadge status={currentStatus} /> The payment hold has ended and the rooms were released.</p>
        </Alert>
      ) : null}

      {currentStatus === 'CANCELLED' ? (
        <Alert variant="warning" title="This reservation was cancelled">
          <p><StatusBadge status={currentStatus} /></p>
        </Alert>
      ) : null}

      <HotelReservationCancellation
        id={id}
        bookingStatus={booking.status}
        refundDueCents={booking.refundDueCents}
        onCancelled={onCancelled}
        onCancellationPendingRefund={onCancellationPendingRefund}
      />

      {polled.phase === 'unavailable' ? (
        <Alert variant="warning" title="Reservation status is unavailable">
          The reservation is no longer open for payment. Its saved details are shown below.
        </Alert>
      ) : null}

      <div className={styles.details}>
        <section className={`card ${styles.detailsSection}`} aria-labelledby="stay-heading">
          <h2 id="stay-heading">Stay</h2>
          <dl className={styles.summary}>
            <div>
              <dt>Check-in</dt>
              <dd><time dateTime={booking.checkIn}>{formatInZone(booking.checkIn, 'UTC', { dateOnly: true })}</time></dd>
            </div>
            <div>
              <dt>Check-out</dt>
              <dd><time dateTime={booking.checkOut}>{formatInZone(booking.checkOut, 'UTC', { dateOnly: true })}</time></dd>
            </div>
            <div>
              <dt>Length</dt>
              <dd>{booking.nights} {plural(booking.nights, 'night')}</dd>
            </div>
            <div>
              <dt>Status</dt>
              <dd><StatusBadge status={currentStatus} /></dd>
            </div>
          </dl>
          <div>
            <h3>{booking.hotel.name}</h3>
            {booking.hotel.address ? <p>{booking.hotel.address}</p> : null}
            {booking.hotel.checkInTime ? <p>Hotel check-in time: {booking.hotel.checkInTime}</p> : null}
            {booking.hotel.checkOutTime ? <p>Hotel check-out time: {booking.hotel.checkOutTime}</p> : null}
          </div>
        </section>

        <section className={`card ${styles.detailsSection}`} aria-labelledby="rooms-heading">
          <h2 id="rooms-heading">Rooms and guests</h2>
          <p>
            {booking.guests.adults} {plural(booking.guests.adults, 'adult')} · {booking.guests.children}{' '}
            {plural(booking.guests.children, 'child', 'children')} total
          </p>
          <ul className={styles.roomList}>
            {booking.rooms.map((room) => (
              <li className={styles.room} key={room.roomId}>
                <p className={styles.roomName}>{room.type} room {room.name}</p>
                <p className={styles.roomPrice}>{formatMoney(room.totalCents, booking.currency)}</p>
                <p className={styles.roomInfo}>
                  {room.adults} {plural(room.adults, 'adult')} · {room.children}{' '}
                  {plural(room.children, 'child', 'children')} · Capacity {room.maxOccupancy}
                </p>
                <p className={styles.roomInfo}>
                  {formatMoney(room.pricePerNightCents, booking.currency)} per night
                </p>
              </li>
            ))}
          </ul>
        </section>

        <section className={`card ${styles.detailsSection}`} aria-labelledby="total-heading">
          <h2 id="total-heading">Payment</h2>
          <dl className={styles.summary}>
            <div>
              <dt>Total</dt>
              <dd><strong>{formatMoney(booking.totalCents, booking.currency)}</strong></dd>
            </div>
            <div>
              <dt>Created</dt>
              <dd><time dateTime={booking.createdAt}>{formatInZone(booking.createdAt, 'UTC', { showZone: true })}</time></dd>
            </div>
          </dl>
          {booking.refund ? (
            <div className={styles.refund}>
              <StatusBadge status={booking.refund.status} />
              <span>Refund amount: {formatMoney(booking.refund.amountCents, booking.currency)}</span>
            </div>
          ) : null}
        </section>

        {booking.status === 'COMPLETED' ? (
          <HotelStayReview bookingId={id} initialReview={reviewOfBooking(booking)} onChanged={() => void detail.mutate()} />
        ) : null}

        <div className={styles.detailLinks}>
          <Link href="/bookings/hotels">Back to hotel reservations</Link>
        </div>
      </div>
    </div>
  );
}
