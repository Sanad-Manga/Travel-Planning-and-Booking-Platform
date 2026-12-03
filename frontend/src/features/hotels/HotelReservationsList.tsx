'use client';

import Link from 'next/link';
import { useState } from 'react';
import { usePaginated } from '@/api/usePaginated';
import { hotelBookingsEndpoint, type HotelBooking, type HotelBookingGroup } from '@/api/hotelBookings';
import { Alert } from '@/components/Alert';
import { Countdown } from '@/components/Countdown';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { Skeleton } from '@/components/Skeleton';
import { Spinner } from '@/components/Spinner';
import { StatusBadge } from '@/components/StatusBadge';
import { toFriendlyError } from '@/lib/apiError';
import { formatMoney } from '@/lib/formatMoney';
import styles from './hotel-reservations.module.css';

const GROUPS: Array<{ value: HotelBookingGroup; label: string; emptyTitle: string; emptyDescription: string }> = [
  {
    value: 'UPCOMING',
    label: 'Upcoming',
    emptyTitle: 'No upcoming hotel reservations',
    emptyDescription: 'Reservations awaiting payment and your future stays will appear here.',
  },
  {
    value: 'PAST',
    label: 'Past',
    emptyTitle: 'No past hotel reservations',
    emptyDescription: 'Completed and previous stays will appear here.',
  },
  {
    value: 'CANCELLED',
    label: 'Cancelled',
    emptyTitle: 'No cancelled hotel reservations',
    emptyDescription: 'Cancelled and expired reservations will appear here.',
  },
];

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return count === 1 ? singular : pluralForm;
}

function guestSummary(booking: HotelBooking): string {
  const { adults, children } = booking.guests;
  return `${adults} ${plural(adults, 'adult')}, ${children} ${plural(children, 'child', 'children')}`;
}

function ReservationCard({
  booking,
  onHoldExpire,
}: {
  booking: HotelBooking;
  onHoldExpire: () => void;
}) {
  const checkoutHref = `/checkout/hotel/${encodeURIComponent(booking.id)}`;

  return (
    <article className={`card ${styles.reservationCard}`}>
      <div className={styles.cardHeader}>
        <div>
          <h2 className={styles.hotelName}>{booking.hotel.name}</h2>
          <p className={styles.muted}>
            {booking.bookingReference
              ? `Reference ${booking.bookingReference}`
              : 'Reference will be assigned after payment'}
          </p>
        </div>
        <StatusBadge status={booking.status} />
      </div>

      <dl className={styles.summary}>
        <div>
          <dt>Stay</dt>
          <dd>
            <time dateTime={booking.checkIn}>{booking.checkIn}</time>
            {' – '}
            <time dateTime={booking.checkOut}>{booking.checkOut}</time>
            {' · '}
            {booking.nights} {plural(booking.nights, 'night')}
          </dd>
        </div>
        <div>
          <dt>Guests</dt>
          <dd>{guestSummary(booking)}</dd>
        </div>
        <div>
          <dt>Rooms</dt>
          <dd>
            {booking.rooms.map((room) => `${room.type} room ${room.name}`).join(', ')}
          </dd>
        </div>
        <div>
          <dt>Total</dt>
          <dd>{formatMoney(booking.totalCents, booking.currency)}</dd>
        </div>
      </dl>

      {booking.status === 'PENDING_PAYMENT' ? (
        <div className={styles.pendingPayment}>
          {booking.holdExpiresAt ? (
            <Countdown expiresAt={booking.holdExpiresAt} onExpire={onHoldExpire} />
          ) : (
            <p className={styles.muted}>Payment hold expiry is unavailable.</p>
          )}
          <Link className="btn btn-primary" href={checkoutHref}>
            Pay
          </Link>
        </div>
      ) : null}

      <p className={styles.cardAction}>
        <Link href={`/bookings/hotels/${encodeURIComponent(booking.id)}`}>
          View reservation details
        </Link>
      </p>
    </article>
  );
}

export function HotelReservationsList() {
  const [group, setGroup] = useState<HotelBookingGroup>('UPCOMING');
  const list = usePaginated<HotelBooking>(hotelBookingsEndpoint, { group });
  const friendly = list.error ? toFriendlyError(list.error) : null;
  const activeGroup = GROUPS.find((item) => item.value === group) ?? GROUPS[0];

  return (
    <div className={`page ${styles.page}`}>
      <PageHeader
        title="My hotel reservations"
        description="Review upcoming stays, past trips and cancelled reservations."
      />

      <nav className={styles.groupTabs} aria-label="Reservation groups">
        {GROUPS.map((item) => (
          <button
            key={item.value}
            type="button"
            className="btn"
            aria-pressed={group === item.value}
            onClick={() => setGroup(item.value)}
          >
            {item.label}
          </button>
        ))}
      </nav>

      {friendly && !list.data ? (
        <Alert
          variant="error"
          title="We couldn’t load your reservations"
          hint={friendly.hint}
          onRetry={friendly.retryable ? () => void list.revalidate() : undefined}
        >
          {friendly.message}
        </Alert>
      ) : null}

      {!list.data && list.isLoading ? (
        <section className={styles.reservationList} aria-busy="true" aria-label={`${activeGroup.label} reservations`}>
          <p role="status">
            <Spinner size="sm" label="Loading reservations" /> Loading reservations…
          </p>
          {[0, 1, 2].map((item) => (
            <div className={`card ${styles.reservationCard}`} key={item}>
              <Skeleton lines={4} />
            </div>
          ))}
        </section>
      ) : null}

      {list.data && list.data.total === 0 ? (
        <EmptyState
          icon="🏨"
          title={activeGroup.emptyTitle}
          description={activeGroup.emptyDescription}
          action={{ label: 'Search hotels', href: '/hotels' }}
        />
      ) : null}

      {list.data && list.data.total > 0 ? (
        <>
          {friendly ? (
            <Alert
              variant="error"
              title="Your reservations may be out of date"
              hint={friendly.hint}
              onRetry={friendly.retryable ? () => void list.revalidate() : undefined}
            >
              {friendly.message}
            </Alert>
          ) : null}
          <section className={styles.reservationList} aria-busy={list.isValidating} aria-label={`${activeGroup.label} reservations`}>
            {list.items.map((booking) => (
              <ReservationCard key={booking.id} booking={booking} onHoldExpire={() => void list.revalidate()} />
            ))}
            {list.isValidating && !list.isLoading ? (
              <p role="status">
                <Spinner size="sm" label="Updating reservations" /> Updating reservations…
              </p>
            ) : null}
          </section>
          {list.data.totalPages > 1 ? (
            <Pagination {...list.data} page={list.page} onPageChange={list.setPage} />
          ) : null}
        </>
      ) : null}
    </div>
  );
}
