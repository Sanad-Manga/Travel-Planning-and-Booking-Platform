'use client';

import Link from 'next/link';
import { useId, useState } from 'react';
import { hotelDetailsKey, type HotelDetails } from '@/api/hotels';
import { withQuery } from '@/api/types';
import { useApi } from '@/api/useApi';
import { Alert } from '@/components/Alert';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { toFriendlyError } from '@/lib/apiError';
import { HotelRoomSelection } from './HotelRoomSelection';
import { addDaysUtc, isRealCalendarDate, stayDateError, todayUtc } from './hotelDetails';
import styles from './hotel-details.module.css';

export function HotelBookingClient({
  id,
  checkIn,
  checkOut,
  initialHotel,
}: {
  id: string;
  checkIn: string;
  checkOut: string;
  initialHotel?: HotelDetails;
}) {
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

  function clearFieldError(field: string) {
    setBookingFieldErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Home', href: '/' },
          { label: 'Hotels', href: '/hotels' },
          {
            label: hotel?.name ?? 'Hotel details',
            href: withQuery(`/hotels/${encodeURIComponent(id)}`, { checkIn, checkOut }),
          },
          { label: 'Book rooms' },
        ]}
      />
      <PageHeader
        title="Choose rooms and guests"
        description={hotel ? `Select rooms at ${hotel.name} and assign guests to each room.` : 'Select rooms and assign guests to each room.'}
      />

      {!hotel && detail.isLoading ? (
        <div className={styles.loading} aria-busy="true" aria-label="Hotel booking">
          <Skeleton lines={4} />
        </div>
      ) : null}

      {!hotel && detailError?.status === 404 ? (
        <EmptyState title="Hotel not found" description="This hotel may have been removed or is no longer available." />
      ) : null}

      {!hotel && detailError && detailError.status !== 404 ? (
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
          <section className={styles.section} aria-labelledby="hotel-booking-dates-title">
            <h2 id="hotel-booking-dates-title">Your stay</h2>
            <form className={styles.dateForm} method="get" action={`/hotels/${encodeURIComponent(id)}/book`}>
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
                  onChange={() => clearFieldError('checkIn')}
                />
                {bookingFieldErrors.checkIn ? (
                  <p id={`${dateId}-check-in-error`} className="field-error" role="alert">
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
                  onChange={() => clearFieldError('checkOut')}
                />
                {bookingFieldErrors.checkOut ? (
                  <p id={`${dateId}-check-out-error`} className="field-error" role="alert">
                    {bookingFieldErrors.checkOut}
                  </p>
                ) : null}
              </div>
              <button type="submit" className="btn btn-primary">Check rooms</button>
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
                description="Enter valid check-in and check-out dates to continue."
              />
            )}

            <p className={styles.backLink}>
              <Link href={withQuery(`/hotels/${encodeURIComponent(id)}`, { checkIn, checkOut })}>Back to hotel details</Link>
            </p>
          </section>
        </div>
      ) : null}
    </>
  );
}
