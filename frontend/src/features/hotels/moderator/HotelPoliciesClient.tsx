'use client';

import { hotelProfileKey, type HotelPolicies, type HotelProfile } from '@/api/hotels';
import { useApi } from '@/api/useApi';
import { Alert } from '@/components/Alert';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { Card } from '@/components/Card';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { useAuth } from '@/components/AuthProvider';
import { toFriendlyError } from '@/lib/apiError';
import { HotelCancellationTiersForm } from './HotelCancellationTiersForm';
import { HotelCheckTimesForm } from './HotelCheckTimesForm';
import styles from './hotelModerator.module.css';

/**
 * HTL-09 / HTL-10: the hotel moderator's policies page. The stored policies come with the hotel profile (the same
 * key the profile page uses), so a save updates that cache and both forms show what the server now holds.
 */
export function HotelPoliciesClient({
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

  const friendly = error ? toFriendlyError(error) : null;

  // A save returns the stored policies; put them into the profile cache so both forms show what the server holds.
  const applySaved = (updated: HotelPolicies) =>
    mutate((current) => (current ? { ...current, policies: updated } : current), { revalidate: false });

  return (
    <>
      <Breadcrumbs items={[{ label: 'Hotel', href: '/hotel' }, { label: 'Policies' }]} />
      <PageHeader title="Hotel policies" description="Set the standard check-in and check-out times and the cancellation refund tiers." />
      {!hotelId ? (
        <Alert variant="error">Your moderator account is not linked to a hotel. Ask an admin to assign one.</Alert>
      ) : isLoading && !hotel ? (
        <div role="status" aria-busy="true">
          Loading your hotel policies…
          <Skeleton lines={3} />
        </div>
      ) : friendly ? (
        <Alert variant="error" hint={friendly.hint} onRetry={friendly.retryable ? () => void mutate() : undefined}>
          {friendly.message}
        </Alert>
      ) : hotel ? (
        <div className={styles.profileContent}>
          <Card>
            <h2>Check-in and check-out</h2>
            <HotelCheckTimesForm
              key={`${hotel.id}-${hotel.policies.checkInTime}-${hotel.policies.checkOutTime}`}
              hotelId={hotel.id}
              policies={hotel.policies}
              onSaved={applySaved}
            />
          </Card>
          <Card>
            <h2>Cancellation tiers</h2>
            <HotelCancellationTiersForm
              key={`${hotel.id}-${JSON.stringify(hotel.policies.cancellationTiers)}`}
              hotelId={hotel.id}
              tiers={hotel.policies.cancellationTiers}
              onSaved={applySaved}
            />
          </Card>
        </div>
      ) : (
        <Alert variant="error" hint="Try again, or ask an admin to check the hotel assignment.">
          Your hotel policies could not be loaded.
        </Alert>
      )}
    </>
  );
}
