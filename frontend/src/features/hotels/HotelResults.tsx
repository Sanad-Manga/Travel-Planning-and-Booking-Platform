'use client';

import { usePaginated } from '@/api/usePaginated';
import type { HotelSearchFilters, HotelSearchItem } from '@/api/hotels';
import { Alert } from '@/components/Alert';
import { EmptyState } from '@/components/EmptyState';
import { Pagination } from '@/components/Pagination';
import { Skeleton } from '@/components/Skeleton';
import { Spinner } from '@/components/Spinner';
import { toFriendlyError } from '@/lib/apiError';
import { formatMoney } from '@/lib/formatMoney';
import styles from './hotels.module.css';

export interface HotelResultsProps {
  /** The search the URL describes; changing it starts a new list on page 1. */
  filters: HotelSearchFilters;
}

function plural(count: number, one: string, many = `${one}s`): string {
  return count === 1 ? one : many;
}

/** A five-star row that is read out as words, not as symbols. */
function stars(rating: number): string {
  const filled = Math.max(0, Math.min(5, Math.round(rating)));
  return '★'.repeat(filled) + '☆'.repeat(5 - filled);
}

function HotelCard({ hotel, guests }: { hotel: HotelSearchItem; guests: number }) {
  const perNight = hotel.nights > 0 ? Math.round(hotel.cheapestTotalCents / hotel.nights) : hotel.cheapestTotalCents;
  const titleId = `hotel-${hotel.id}`;

  return (
    <article className={`card ${styles.hotelCard}`} aria-labelledby={titleId}>
      <div className={styles.hotelHeading}>
        <div>
          <h3 id={titleId} className={styles.hotelName}>
            {hotel.name}
          </h3>
          <p className={styles.hotelPlace}>
            {hotel.cityName}, {hotel.countryName}
          </p>
        </div>
        <p className={styles.stars} aria-label={`${hotel.starRating} out of 5 stars`}>
          <span aria-hidden="true">{stars(hotel.starRating)}</span>
        </p>
      </div>

      <p className={styles.freeRooms}>
        {hotel.freeRooms} {plural(hotel.freeRooms, 'room')} free for these dates
      </p>

      <dl className={styles.prices}>
        <div>
          <dt>Per night</dt>
          <dd className={styles.priceNight}>{formatMoney(perNight, hotel.currency)}</dd>
        </div>
        <div>
          <dt>
            Total for {hotel.nights} {plural(hotel.nights, 'night')}
          </dt>
          <dd>{formatMoney(hotel.cheapestTotalCents, hotel.currency)}</dd>
        </div>
      </dl>

      <p className={styles.priceNote}>
        Cheapest option for {guests} {plural(guests, 'guest')} in the rooms you asked for.
      </p>
    </article>
  );
}

/**
 * HTL-11 / HTL-12: the result list. It owns pagination (ten per page) through `usePaginated`, so the
 * URL keeps the search but not the page: a new search always starts on page 1. Prices come from the
 * backend as integer cents and are shown with `formatMoney`.
 */
export function HotelResults({ filters }: HotelResultsProps) {
  const list = usePaginated<HotelSearchItem>('/api/hotels/search', filters);
  const { data, items, error, isLoading, isValidating, page, setPage, revalidate } = list;
  const friendly = error ? toFriendlyError(error) : null;

  if (friendly && !data) {
    return (
      <Alert
        variant="error"
        title="We couldn’t load the hotels"
        hint={friendly.hint}
        onRetry={friendly.retryable ? () => void revalidate() : undefined}
      >
        {friendly.message}
      </Alert>
    );
  }

  if (!data && isLoading) {
    return (
      <section className={styles.results} aria-busy="true" aria-label="Hotel results">
        <p className={styles.resultCount}>
          <Spinner size="sm" label="Searching hotels" /> Searching hotels…
        </p>
        <div className={styles.resultsGrid}>
          {Array.from({ length: 3 }, (_, index) => (
            <div key={index} className={`card ${styles.hotelCard}`}>
              <Skeleton lines={4} />
            </div>
          ))}
        </div>
      </section>
    );
  }

  if (data && data.total === 0) {
    return (
      <EmptyState
        icon="🏨"
        title="No hotels match this search"
        description="Try other dates, fewer rooms, a wider price range or a different destination."
      />
    );
  }

  if (!data) return null;

  const nights = items[0]?.nights ?? 0;
  const rooms = filters.rooms ?? 1;

  return (
    <section className={styles.results} aria-busy={isValidating} aria-label="Hotel results">
      {friendly ? (
        <Alert
          variant="error"
          title="These results may be out of date"
          hint={friendly.hint}
          onRetry={friendly.retryable ? () => void revalidate() : undefined}
        >
          {friendly.message}
        </Alert>
      ) : null}

      <p className={styles.resultCount} role="status">
        <strong>
          {data.total} {plural(data.total, 'hotel')}
        </strong>{' '}
        found for {filters.guests} {plural(filters.guests, 'guest')} in {rooms} {plural(rooms, 'room')}
        {nights > 0 ? ` · ${nights} ${plural(nights, 'night')}` : ''}
        {isValidating && !isLoading ? (
          <>
            {' '}
            <Spinner size="sm" label="Updating results" />
          </>
        ) : null}
      </p>

      <div className={styles.resultsGrid}>
        {items.map((hotel) => (
          <HotelCard key={hotel.id} hotel={hotel} guests={filters.guests} />
        ))}
      </div>

      {data.totalPages > 1 ? (
        <Pagination
          page={page}
          totalPages={data.totalPages}
          total={data.total}
          limit={data.limit}
          onPageChange={setPage}
        />
      ) : null}
    </section>
  );
}
