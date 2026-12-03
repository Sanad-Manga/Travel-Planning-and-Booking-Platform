'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import {
  flightBookingsListKey,
  type FlightBookingGroup,
  type FlightBookingListItem,
  type FlightBookingsPage,
} from '@/api/flightBookings';
import { useApi } from '@/api/useApi';
import { Alert } from '@/components/Alert';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { StatusBadge } from '@/components/StatusBadge';
import { formatMoney } from '@/lib/formatMoney';
import { toFriendlyError } from '@/lib/apiError';
import { CABIN_LABELS } from '../searchParams';
import { FlightBookingItinerary } from './FlightBookingItinerary';
import styles from './flight-bookings.module.css';

const GROUPS: ReadonlyArray<{ value: FlightBookingGroup; label: string }> = [
  { value: 'UPCOMING', label: 'Upcoming' },
  { value: 'PAST', label: 'Past' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

export function flightBookingsHref(group: FlightBookingGroup, page = 1): string {
  const query = new URLSearchParams({ group });
  if (page > 1) query.set('page', String(page));
  return `/bookings/flights?${query.toString()}`;
}

function passengerSummary(item: FlightBookingListItem): string {
  const { adults, children, infants } = item.passengerCounts;
  const parts = [
    adults > 0 ? `${adults} adult${adults === 1 ? '' : 's'}` : '',
    children > 0 ? `${children} child${children === 1 ? '' : 'ren'}` : '',
    infants > 0 ? `${infants} infant${infants === 1 ? '' : 's'}` : '',
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : `${item.passengers.length} passengers`;
}

export interface FlightBookingsListProps {
  group: FlightBookingGroup;
  page: number;
  initialData?: FlightBookingsPage;
}

export function FlightBookingsList({ group, page, initialData }: FlightBookingsListProps) {
  const router = useRouter();
  const key = flightBookingsListKey({ group, page, limit: 10 });
  const request = useApi<FlightBookingsPage>(
    key,
    initialData ? { fallbackData: initialData, revalidateOnMount: false } : undefined,
  );
  const data = request.data;
  const friendly = request.error ? toFriendlyError(request.error) : null;
  const heading = GROUPS.find((item) => item.value === group)?.label ?? 'Upcoming';

  useEffect(() => {
    if (!data) return;
    const lastPage = Math.max(1, data.totalPages);
    if (page > lastPage) router.replace(flightBookingsHref(group, lastPage));
  }, [data, group, page, router]);

  return (
    <>
      <PageHeader
        title="My flight bookings"
        description="Review your upcoming, past and cancelled flight bookings."
        action={<Link className="btn" href="/flights">Search flights</Link>}
      />

      <nav className={styles.tabs} aria-label="Flight booking groups">
        {GROUPS.map((item) => (
          <Link
            aria-current={item.value === group ? 'page' : undefined}
            className={`btn${item.value === group ? ` ${styles.activeTab}` : ''}`}
            href={flightBookingsHref(item.value)}
            key={item.value}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {!data && request.isLoading ? (
        <div aria-busy="true" aria-label="Flight bookings">
          <Skeleton lines={5} />
          <Skeleton lines={4} />
        </div>
      ) : null}

      {!data && friendly ? (
        <Alert
          variant="error"
          title="We couldn’t load your flight bookings"
          hint={friendly.hint}
          onRetry={friendly.retryable ? () => void request.mutate() : undefined}
        >
          {friendly.message}
        </Alert>
      ) : null}

      {data && data.items.length === 0 ? (
        <EmptyState
          title={`No ${heading.toLowerCase()} flight bookings`}
          description={
            group === 'UPCOMING'
              ? 'When you book a flight, it will appear here.'
              : group === 'PAST'
                ? 'Completed and departed bookings will appear here.'
                : 'Bookings you cancel will appear here.'
          }
          action={group === 'UPCOMING' ? { label: 'Search flights', href: '/flights' } : undefined}
        />
      ) : null}

      {data && data.items.length > 0 ? (
        <>
          <ul className={styles.list} aria-label={`${heading} flight bookings`}>
            {data.items.map((item) => (
              <li key={item.id}>
                <BookingCard item={item} />
              </li>
            ))}
          </ul>
          {data.totalPages > 1 ? (
            <nav className={styles.pagination} aria-label="Flight booking pages">
              {page > 1 ? <Link className="btn" href={flightBookingsHref(group, page - 1)} aria-label="Previous page">Previous</Link> : <span />}
              <span>Page {data.page} of {data.totalPages}</span>
              {page < data.totalPages ? <Link className="btn" href={flightBookingsHref(group, page + 1)} aria-label="Next page">Next</Link> : <span />}
            </nav>
          ) : null}
        </>
      ) : null}
    </>
  );
}

function BookingCard({ item }: { item: FlightBookingListItem }) {
  const route = `${item.flight.departureAirport} to ${item.flight.arrivalAirport}`;
  const passengers = passengerSummary(item);

  return (
    <article className={`card ${styles.bookingCard}`}>
      <header className={styles.bookingHeader}>
        <div>
          <h2>{route}</h2>
          <p className={styles.route}>
            {item.flight.flightNumber}
            {item.segments.length > 1 ? ` · ${item.segments.length} flight segments` : ''}
          </p>
        </div>
        <StatusBadge status={item.status} />
      </header>

      <FlightBookingItinerary segments={item.segments} currency={item.currency} />

      <dl className={styles.summary}>
        <div>
          <dt>Booking reference</dt>
          <dd>{item.bookingReference ?? (item.status === 'PENDING_PAYMENT' ? 'Available after payment' : 'Not available')}</dd>
        </div>
        <div>
          <dt>Passengers</dt>
          <dd>{passengers}</dd>
        </div>
        <div>
          <dt>Cabin</dt>
          <dd>{CABIN_LABELS[item.cabinClass]}</dd>
        </div>
        <div>
          <dt>Total</dt>
          <dd>{formatMoney(item.totalCents, item.currency)}</dd>
        </div>
      </dl>

      <div className={styles.actions}>
        <Link
          className="btn btn-primary"
          href={`/bookings/flights/${encodeURIComponent(item.id)}`}
          aria-label={`View booking details for ${item.flight.flightNumber}`}
        >
          View details
        </Link>
      </div>
    </article>
  );
}
