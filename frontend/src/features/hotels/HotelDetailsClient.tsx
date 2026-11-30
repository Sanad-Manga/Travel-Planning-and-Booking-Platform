'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useId, useState } from 'react';
import { hotelDetailsKey, type HotelDetails } from '@/api/hotels';
import { useApi } from '@/api/useApi';
import { Alert } from '@/components/Alert';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { toFriendlyError } from '@/lib/apiError';
import { HotelReviews } from './HotelReviews';
import { HotelRoomSelection } from './HotelRoomSelection';
import { addDaysUtc, hotelStars, isRealCalendarDate, stayDateError, todayUtc } from './hotelDetails';
import styles from './hotel-details.module.css';

interface HotelDetailsClientProps {
  id: string;
  checkIn: string;
  checkOut: string;
  initialHotel?: HotelDetails;
}

function amenityLabel(value: string): string {
  return value
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

export function HotelDetailsClient({ id, checkIn, checkOut, initialHotel }: HotelDetailsClientProps) {
  const dateId = useId();
  const [bookingFieldErrors, setBookingFieldErrors] = useState<Record<string, string>>({});
  const dateError = stayDateError(checkIn, checkOut);
  const validStay = Boolean(checkIn && checkOut && !dateError);
  const detail = useApi<HotelDetails>(
    hotelDetailsKey(id, validStay ? { checkIn, checkOut, page: 1, limit: 10 } : undefined),
    initialHotel ? { fallbackData: initialHotel, revalidateOnMount: false } : undefined,
  );
  const hotel = detail.data;
  const today = todayUtc();
  const minimumCheckOut = isRealCalendarDate(checkIn) ? addDaysUtc(checkIn, 1) : addDaysUtc(today, 1);
  const detailError = detail.error ? toFriendlyError(detail.error) : null;
  const notFound = detailError?.status === 404;

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Home', href: '/' },
          { label: 'Hotels', href: '/hotels' },
          { label: hotel?.name ?? 'Hotel details' },
        ]}
      />
      <PageHeader
        title={hotel?.name ?? 'Hotel details'}
        description={hotel?.address || 'View hotel photos, amenities, policies, rooms and guest reviews.'}
      />

      {!hotel && detail.isLoading ? (
        <div className={styles.loading} aria-busy="true" aria-label="Hotel details">
          <Skeleton lines={5} />
          <Skeleton lines={4} />
        </div>
      ) : null}

      {!hotel && detailError && notFound ? (
        <EmptyState
          title="Hotel not found"
          description="This hotel may have been removed or is no longer available."
          action={{ label: 'Browse hotels', href: '/hotels' }}
        />
      ) : null}

      {!hotel && detailError && !notFound ? (
        <Alert
          variant="error"
          title="We couldn’t load this hotel"
          hint={detailError.hint}
          onRetry={detailError.retryable ? () => void detail.mutate() : undefined}
        >
          {detailError.message}
        </Alert>
      ) : null}

      {hotel ? (
        <div className={styles.details}>
          <section className={styles.section} aria-labelledby="hotel-overview-title">
            <div className={styles.overviewHeading}>
              <div>
                <h2 id="hotel-overview-title">About this hotel</h2>
                <p className={styles.location}>{hotel.cityId} · {hotel.countryCode}</p>
              </div>
              <p className={styles.hotelStars} aria-label={`${hotel.starRating} out of 5 hotel stars`}>
                <span aria-hidden="true">{hotelStars(hotel.starRating)}</span>
                <span>{hotel.starRating}-star hotel</span>
              </p>
            </div>
            <p className={styles.description}>{hotel.description}</p>
            <p className={styles.address}>{hotel.address}</p>

            <h3>Amenities</h3>
            {hotel.amenities.length > 0 ? (
              <ul className={styles.amenities}>
                {hotel.amenities.map((amenity) => <li key={amenity}>{amenityLabel(amenity)}</li>)}
              </ul>
            ) : (
              <p className={styles.muted}>No amenities have been listed.</p>
            )}
          </section>

          <section className={styles.section} aria-labelledby="hotel-photos-title">
            <h2 id="hotel-photos-title">Photos</h2>
            {hotel.photos.length > 0 ? (
              <ul className={styles.photos}>
                {hotel.photos.map((photo, index) => (
                  <li key={photo.id}>
                    <Image
                      src={photo.url}
                      alt={`${hotel.name}, photo ${index + 1}`}
                      width={720}
                      height={480}
                      sizes="(max-width: 40rem) 100vw, (max-width: 64rem) 50vw, 33vw"
                      unoptimized
                    />
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.muted}>No photos are available for this hotel.</p>
            )}
          </section>

          <section className={styles.section} aria-labelledby="hotel-policies-title">
            <h2 id="hotel-policies-title">Hotel policies</h2>
            <dl className={styles.policyTimes}>
              <div>
                <dt>Check-in</dt>
                <dd>{hotel.policies.checkInTime ?? 'Not set by the hotel'}</dd>
              </div>
              <div>
                <dt>Check-out</dt>
                <dd>{hotel.policies.checkOutTime ?? 'Not set by the hotel'}</dd>
              </div>
            </dl>
            <h3>Cancellation policy</h3>
            {hotel.policies.cancellationTiers.length > 0 ? (
              <ul className={styles.policyList}>
                {hotel.policies.cancellationTiers.map((tier) => (
                  <li key={tier.daysBeforeThreshold}>
                    {tier.daysBeforeThreshold === 0
                      ? `On or before check-in: ${tier.refundPercent}% refund`
                      : `At least ${tier.daysBeforeThreshold} ${tier.daysBeforeThreshold === 1 ? 'day' : 'days'} before check-in: ${tier.refundPercent}% refund`}
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.muted}>No cancellation refunds are available.</p>
            )}
          </section>

          <section className={styles.section} aria-labelledby="hotel-availability-title">
            <h2 id="hotel-availability-title">Rooms and dates</h2>
            <p className={styles.muted}>Choose your stay dates to see rooms free for the whole visit.</p>
            <form className={styles.dateForm} method="get" action={`/hotels/${encodeURIComponent(id)}`}>
              <div className={styles.dateField}>
                <label htmlFor={`${dateId}-check-in`}>Check-in</label>
                <input
                  id={`${dateId}-check-in`}
                  className="field-input"
                  type="date"
                  name="checkIn"
                  required
                  min={today}
                  defaultValue={checkIn}
                  aria-invalid={bookingFieldErrors.checkIn ? true : undefined}
                  aria-describedby={bookingFieldErrors.checkIn ? `${dateId}-check-in-error` : undefined}
                />
                {bookingFieldErrors.checkIn ? (
                  <p id={`${dateId}-check-in-error`} className="field-error">
                    {bookingFieldErrors.checkIn}
                  </p>
                ) : null}
              </div>
              <div className={styles.dateField}>
                <label htmlFor={`${dateId}-check-out`}>Check-out</label>
                <input
                  id={`${dateId}-check-out`}
                  className="field-input"
                  type="date"
                  name="checkOut"
                  required
                  min={minimumCheckOut}
                  defaultValue={checkOut}
                  aria-invalid={bookingFieldErrors.checkOut ? true : undefined}
                  aria-describedby={bookingFieldErrors.checkOut ? `${dateId}-check-out-error` : undefined}
                />
                {bookingFieldErrors.checkOut ? (
                  <p id={`${dateId}-check-out-error`} className="field-error">
                    {bookingFieldErrors.checkOut}
                  </p>
                ) : null}
              </div>
              <button type="submit" className="btn btn-primary">Show available rooms</button>
            </form>

            {dateError ? (
              <Alert variant="warning" title="Check your stay dates">{dateError}</Alert>
            ) : validStay ? (
              <HotelRoomSelection
                key={`${id}:${checkIn}:${checkOut}`}
                hotelId={id}
                checkIn={checkIn}
                checkOut={checkOut}
                initialRooms={hotel.rooms ?? undefined}
                onFieldErrors={setBookingFieldErrors}
              />
            ) : (
              <EmptyState
                title="Choose dates to see free rooms"
                description="Enter check-in and check-out dates above to check availability."
              />
            )}
          </section>

          <HotelReviews hotelId={id} hotel={hotel} />

          <p className={styles.backLink}>
            <Link href="/hotels">Back to hotels</Link>
          </p>
        </div>
      ) : null}
    </>
  );
}
