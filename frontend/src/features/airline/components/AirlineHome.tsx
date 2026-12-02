'use client';

import Link from 'next/link';
import { Alert } from '@/components/Alert';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { StatusBadge } from '@/components/StatusBadge';
import { useAuth } from '@/components/AuthProvider';
import { useApi } from '@/api/useApi';
import { toFriendlyError } from '@/lib/apiError';
import { airlineKey, FLIGHT_STATUSES, type Airline, type AirlineHomeData } from '../api';
import styles from '../airline.module.css';

const LABELS: Record<string, string> = { SCHEDULED: 'Scheduled flights', DEPARTED: 'Departed flights', CANCELLED: 'Cancelled flights' };

/** FLT-01: the airline moderator's home. The server fills it in; if the server could not (expired session) the browser loads the airline. */
export function AirlineHome({ initial }: { initial: AirlineHomeData }) {
  const { user } = useAuth();
  const airlineId = initial.airlineId ?? user?.airlineId ?? null;
  const { data, error, isLoading, mutate } = useApi<Airline>(airlineId ? airlineKey(airlineId) : null, { fallbackData: initial.airline });

  if (!airlineId) {
    return <Alert variant="warning">Your account is not linked to an airline yet. Ask an admin to link it.</Alert>;
  }
  if (isLoading && !data) return <Skeleton lines={4} />;
  if (error || !data) {
    const friendly = toFriendlyError(error);
    return (
      <Alert variant="error" hint={friendly.hint} onRetry={() => void mutate()}>
        {friendly.message}
      </Alert>
    );
  }

  return (
    <>
      <PageHeader title={data.name} description={`Airline code ${data.code}`} action={<Link className="btn btn-primary" href="/airline/flights/new">New flight</Link>} />
      <p>
        <StatusBadge status={data.isActive ? 'ACTIVE' : 'INACTIVE'} />
      </p>
      {initial.counts ? (
        <ul className={styles.stats} aria-label="Your flights">
          {FLIGHT_STATUSES.map((status) => (
            <li key={status} className={styles.stat}>
              <span className={styles.statValue}>{initial.counts?.[status] ?? 0}</span>
              <span className={styles.statLabel}>{LABELS[status]}</span>
            </li>
          ))}
        </ul>
      ) : null}
      <ul className={styles.links}>
        <li><Link href="/airline/flights">See and manage your flights</Link></li>
        <li><Link href="/airline/policies">Set baggage and cancellation policies</Link></li>
        <li><Link href="/airline/profile">Edit your airline profile and logo</Link></li>
      </ul>
    </>
  );
}
