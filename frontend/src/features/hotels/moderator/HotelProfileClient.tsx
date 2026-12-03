'use client';

import { useCallback } from 'react';
import { hotelProfileKey, type HotelProfile, type HotelProfileUpdateResponse } from '@/api/hotels';
import { useApi } from '@/api/useApi';
import { Alert } from '@/components/Alert';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { Card } from '@/components/Card';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { useAuth } from '@/components/AuthProvider';
import { toFriendlyError } from '@/lib/apiError';
import type { ImageReference } from '@/components/ImageUploader';
import { HotelPhotoManager } from './HotelPhotoManager';
import { HotelProfileForm } from './HotelProfileForm';
import styles from './hotelModerator.module.css';

export function HotelProfileClient({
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

  const updatePhotos = useCallback(
    (update: (current: readonly ImageReference[]) => ImageReference[]) => {
      void mutate(
        (current) => (current ? { ...current, photos: update(current.photos) } : current),
        { revalidate: false },
      );
    },
    [mutate],
  );

  return (
    <>
      <Breadcrumbs items={[{ label: 'Hotel', href: '/hotel' }, { label: 'Profile' }]} />
      <PageHeader title="Hotel profile" description="Keep your hotel details and photos up to date." />
      {!hotelId ? (
        <Alert variant="error">Your moderator account is not linked to a hotel. Ask an admin to assign one.</Alert>
      ) : isLoading && !hotel ? (
        <div role="status" aria-busy="true">
          Loading your hotel profile…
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
        <div className={styles.profileContent}>
          <Card>
            <h2>Hotel details</h2>
            <HotelProfileForm
              key={hotel.id}
              hotel={hotel}
              onSaved={(updated: HotelProfileUpdateResponse) =>
                mutate((current) => (current ? { ...current, ...updated } : current), { revalidate: false })
              }
            />
          </Card>
          <HotelPhotoManager
            key={hotel.id}
            hotelId={hotel.id}
            images={hotel.photos}
            onChange={updatePhotos}
          />
        </div>
      ) : (
        <Alert variant="error" hint="Try again, or ask an admin to check the hotel assignment.">
          Your hotel profile could not be loaded.
        </Alert>
      )}
    </>
  );
}
