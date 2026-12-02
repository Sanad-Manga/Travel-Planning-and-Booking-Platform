'use client';

import { useState } from 'react';
import { hotelReviewsKey, type HotelDetails, type HotelReviewsResponse } from '@/api/hotels';
import { useApi } from '@/api/useApi';
import { Alert } from '@/components/Alert';
import { EmptyState } from '@/components/EmptyState';
import { Pagination } from '@/components/Pagination';
import { Skeleton } from '@/components/Skeleton';
import { formatInZone } from '@/lib/formatInZone';
import { toFriendlyError } from '@/lib/apiError';
import { hotelStars } from './hotelDetails';
import styles from './hotel-details.module.css';

const REVIEW_PAGE_SIZE = 10;

export function HotelReviews({ hotelId, hotel }: { hotelId: string; hotel: HotelDetails }) {
  const [page, setPage] = useState(1);
  const request = useApi<HotelReviewsResponse>(hotelReviewsKey(hotelId, { page, limit: REVIEW_PAGE_SIZE }));
  const { data, error, isLoading, mutate } = request;
  const friendly = error ? toFriendlyError(error) : null;
  // The review endpoint is the freshest summary; its null means "no ratings", so don't fall back then.
  const averageRating = data ? data.averageRating : hotel.averageRating;
  const reviewCount = data ? data.reviewCount : hotel.reviewCount;

  return (
    <section className={styles.section} aria-labelledby="hotel-reviews-title">
      <div className={styles.sectionHeading}>
        <div>
          <h2 id="hotel-reviews-title">Guest reviews</h2>
          <p className={styles.muted}>
            {averageRating === null ? 'No guest ratings yet' : `${averageRating.toFixed(1)} out of 5`}
            {' · '}
            {reviewCount} {reviewCount === 1 ? 'review' : 'reviews'}
          </p>
        </div>
      </div>

      {friendly && !data ? (
        <Alert
          variant="error"
          title="We couldn’t load the reviews"
          hint={friendly.hint}
          onRetry={friendly.retryable ? () => void mutate() : undefined}
        >
          {friendly.message}
        </Alert>
      ) : null}

      {!data && isLoading ? (
        <div className={styles.reviewList} aria-busy="true" aria-label="Guest reviews">
          <Skeleton lines={3} />
          <Skeleton lines={3} />
        </div>
      ) : null}

      {data && friendly ? (
        <Alert
          variant="error"
          title="These reviews may be out of date"
          hint={friendly.hint}
          onRetry={friendly.retryable ? () => void mutate() : undefined}
        >
          {friendly.message}
        </Alert>
      ) : null}

      {data && data.reviewCount === 0 ? (
        <EmptyState title="No reviews yet" description="Guest reviews will appear here after a stay is completed." />
      ) : null}

      {data && data.reviewCount > 0 ? (
        <>
          <ul className={styles.reviewList}>
            {data.reviews.items.map((review) => (
              <li className={styles.review} key={review.id}>
                <div className={styles.reviewHeading}>
                  <strong>{review.authorName}</strong>
                  <time dateTime={review.createdAt}>{formatInZone(review.createdAt, 'UTC', { dateOnly: true })}</time>
                </div>
                <p className={styles.reviewStars} aria-label={`${review.rating} out of 5 stars`}>
                  <span aria-hidden="true">{hotelStars(review.rating)}</span>
                </p>
                <p className={styles.reviewComment}>{review.comment || 'No written review.'}</p>
                {review.reply ? (
                  <div className={styles.reviewReply}>
                    <strong>Hotel reply</strong>
                    <p>{review.reply}</p>
                  </div>
                ) : null}
              </li>
            ))}
          </ul>
          {data.reviews.totalPages > 1 ? (
            <Pagination {...data.reviews} onPageChange={setPage} />
          ) : null}
        </>
      ) : null}
    </section>
  );
}
