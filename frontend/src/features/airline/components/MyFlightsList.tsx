'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useApi } from '@/api/useApi';
import { Alert } from '@/components/Alert';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { StatusBadge } from '@/components/StatusBadge';
import { toFriendlyError } from '@/lib/apiError';
import { formatInZone } from '@/lib/formatInZone';
import { myFlightsKey, type MyFlight, type MyFlightsPage } from '../api';
import styles from '../airline.module.css';

const PAGE_SIZE = 10;

export function myFlightsHref(page: number): string {
  return page > 1 ? `/airline/flights?page=${page}` : '/airline/flights';
}

export function MyFlightsList({ page, initialData }: { page: number; initialData?: MyFlightsPage }) {
  const router = useRouter();
  const request = useApi<MyFlightsPage>(
    myFlightsKey({ page, limit: PAGE_SIZE }),
    initialData ? { fallbackData: initialData, revalidateOnMount: false } : undefined,
  );
  const { data, error, isLoading, mutate } = request;
  const friendly = error ? toFriendlyError(error) : null;

  useEffect(() => {
    if (!data) return;
    const lastPage = Math.max(1, data.totalPages);
    if (page > lastPage) router.replace(myFlightsHref(lastPage));
  }, [data, page, router]);

  return (
    <>
      <PageHeader
        title="My flights"
        description="View all flights operated by your airline and their current status."
        action={<Link className="btn btn-primary" href="/airline/flights/new">New flight</Link>}
      />

      {!data && isLoading ? (
        <div aria-busy="true" aria-label="My flights">
          <Skeleton lines={5} />
          <Skeleton lines={4} />
        </div>
      ) : null}

      {!data && friendly ? (
        <Alert
          variant="error"
          title="We couldn’t load your flights"
          hint={friendly.hint}
          onRetry={friendly.retryable ? () => void mutate() : undefined}
        >
          {friendly.message}
        </Alert>
      ) : null}

      {data && friendly ? (
        <Alert
          variant="warning"
          title="Your flight list may be out of date"
          hint={friendly.hint}
          onRetry={() => void mutate()}
        >
          {friendly.message}
        </Alert>
      ) : null}

      {data && data.items.length === 0 ? (
        <EmptyState
          title="No flights yet"
          description="Flights you create for your airline will appear here."
          action={{ label: 'Create a flight', href: '/airline/flights/new' }}
        />
      ) : null}

      {data && data.items.length > 0 ? (
        <>
          <ul className={styles.flightsList} aria-label="My flights">
            {data.items.map((flight) => <li key={flight.id}><FlightCard flight={flight} /></li>)}
          </ul>
          {data.totalPages > 1 ? (
            <nav className={styles.flightPagination} aria-label="Flight pages">
              {page > 1 ? <Link className="btn" href={myFlightsHref(page - 1)} aria-label="Previous page">Previous</Link> : <span />}
              <span>Page {data.page} of {data.totalPages}</span>
              {page < data.totalPages ? <Link className="btn" href={myFlightsHref(page + 1)} aria-label="Next page">Next</Link> : <span />}
            </nav>
          ) : null}
        </>
      ) : null}
    </>
  );
}

function FlightCard({ flight }: { flight: MyFlight }) {
  return (
    <article className={`card ${styles.flightCard}`}>
      <header className={styles.flightHeader}>
        <div>
          <h2 className={styles.flightTitle}>
            <Link href={`/airline/flights/${encodeURIComponent(flight.id)}`} aria-label={`View flight ${flight.flightNumber}`}>
              {flight.flightNumber}
            </Link>
          </h2>
          <p className={styles.flightRoute}>{flight.departureAirport} to {flight.arrivalAirport}</p>
        </div>
        <StatusBadge status={flight.status} />
      </header>
      <dl className={styles.flightSchedule}>
        <div>
          <dt>Departure</dt>
          <dd><time dateTime={flight.departureAt}>{formatInZone(flight.departureAt, flight.departureTimeZone, { showZone: true })}</time></dd>
        </div>
        <div>
          <dt>Arrival</dt>
          <dd><time dateTime={flight.arrivalAt}>{formatInZone(flight.arrivalAt, flight.arrivalTimeZone, { showZone: true })}</time></dd>
        </div>
      </dl>
      <div className={styles.flightActions}>
        <Link
          className="btn btn-sm"
          href={`/airline/flights/${encodeURIComponent(flight.id)}/bookings`}
          aria-label={`View bookings and passengers for flight ${flight.flightNumber}`}
        >
          Bookings and passengers
        </Link>
      </div>
    </article>
  );
}
