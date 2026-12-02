'use client';

import Link from 'next/link';
import { useAuth } from '@/components/AuthProvider';
import { Alert } from '@/components/Alert';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { Card } from '@/components/Card';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { useApi } from '@/api/useApi';
import { hotelProfileKey, type HotelProfile } from '@/api/hotels';
import { toFriendlyError } from '@/lib/apiError';
import styles from './hotelModerator.module.css';

export function HotelHomeClient({
  initialHotelId,
  initialProfile,
}: {
  initialHotelId: string | null;
  initialProfile?: HotelProfile;
}) {
  const { user, loading } = useAuth();
  const hotelId =
    user?.role === 'HOTEL_MODERATOR' ? user.hotelId : loading ? initialHotelId ?? undefined : undefined;
  const hasInitial = Boolean(hotelId && hotelId === initialHotelId && initialProfile);
  const { data: hotel, error, isLoading, mutate } = useApi<HotelProfile>(
    hotelId ? hotelProfileKey(hotelId) : null,
    hasInitial ? { fallbackData: initialProfile } : undefined,
  );

  return (
    <>
      <Breadcrumbs items={[{ label: 'Hotel' }]} />
      <PageHeader title="Hotel overview" description="Manage your hotel profile and day-to-day operations." />
      {!hotelId ? (
        <Alert variant="error">Your moderator account is not linked to a hotel. Ask an admin to assign one.</Alert>
      ) : isLoading && !hotel ? (
        <div role="status" aria-busy="true">
          Loading your hotel…
          <Skeleton lines={3} />
        </div>
      ) : error ? (
        <Alert
          variant="error"
          hint={toFriendlyError(error).hint}
          onRetry={toFriendlyError(error).retryable ? () => void mutate() : undefined}
        >
          {toFriendlyError(error).message}
        </Alert>
      ) : hotel ? (
        <Card>
          <div className={styles.hotelSummary}>
            <div>
              <p className={styles.eyebrow}>Your hotel</p>
              <h2>{hotel.name}</h2>
              <p>{hotel.address}</p>
              <p>
                {hotel.cityId} · {hotel.countryCode}
              </p>
            </div>
            <Link className="btn btn-primary" href="/hotel/profile">
              Edit profile
            </Link>
          </div>
          <p className={styles.description}>{hotel.description}</p>
        </Card>
      ) : (
        <Alert variant="error" hint="Try loading the hotel profile again, or ask an admin to check the hotel assignment.">
          Your hotel profile could not be loaded.
        </Alert>
      )}
      <section className={styles.destinationSection} aria-labelledby="hotel-pages-heading">
        <h2 id="hotel-pages-heading">Hotel management</h2>
        <ul className={styles.destinationList}>
          <li><Link href="/hotel/profile">Hotel profile</Link></li>
          <li><Link href="/hotel/rooms">Rooms</Link></li>
          <li><Link href="/hotel/status">Availability</Link></li>
          <li><Link href="/hotel/policies">Policies</Link></li>
          <li><Link href="/hotel/reservations">Reservations</Link></li>
          <li><Link href="/hotel/reviews">Reviews</Link></li>
        </ul>
      </section>
    </>
  );
}
