'use client';

import { useId, useState, type FormEvent } from 'react';
import { hotelReviewsKey, replyToHotelReview, type HotelReview, type HotelReviewsResponse } from '@/api/hotels';
import { useApi } from '@/api/useApi';
import { Alert } from '@/components/Alert';
import { useAuth } from '@/components/AuthProvider';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { Skeleton } from '@/components/Skeleton';
import { formatInZone } from '@/lib/formatInZone';
import { toFriendlyError } from '@/lib/apiError';
import styles from './hotelModerator.module.css';

const REVIEW_PAGE_SIZE = 10;
const REPLY_MAX_LENGTH = 1000;

export function HotelModeratorReviewsClient() {
  const { user, loading } = useAuth();
  const hotelId = user?.role === 'HOTEL_MODERATOR' ? user.hotelId ?? null : null;
  const [page, setPage] = useState(1);
  const list = useApi<HotelReviewsResponse>(
    hotelId ? hotelReviewsKey(hotelId, { page, limit: REVIEW_PAGE_SIZE }) : null,
  );
  const friendly = list.error ? toFriendlyError(list.error) : null;

  if (loading && !hotelId) {
    return <p role="status" aria-busy="true">Loading your hotel reviews…</p>;
  }

  if (!hotelId) {
    return (
      <>
        <Breadcrumbs items={[{ label: 'Hotel', href: '/hotel' }, { label: 'Reviews' }]} />
        <PageHeader title="Reviews" description="Read and reply to guest reviews for your hotel." />
        <Alert variant="error">Your moderator account is not linked to a hotel. Ask an admin to assign one.</Alert>
      </>
    );
  }

  const saveReply = async (reviewId: string, reply: string) => {
    const updated = await replyToHotelReview(reviewId, { reply });
    void list.mutate(
      (current) => current
        ? {
            ...current,
            reviews: {
              ...current.reviews,
              items: current.reviews.items.map((item) => item.id === reviewId ? updated : item),
            },
          }
        : current,
      { revalidate: false },
    );
    return updated;
  };

  return (
    <>
      <Breadcrumbs items={[{ label: 'Hotel', href: '/hotel' }, { label: 'Reviews' }]} />
      <PageHeader title="Reviews" description="Read and reply once to guest reviews for your hotel." />

      <section className={styles.card} aria-label="Guest reviews">
        {list.error && !list.data && friendly ? (
          <Alert
            variant="error"
            title="We couldn’t load the reviews"
            hint={friendly.hint}
            onRetry={friendly.retryable ? () => void list.mutate() : undefined}
          >
            {friendly.message}
          </Alert>
        ) : null}

        {!list.data && list.isLoading ? (
          <div role="status" aria-busy="true">
            Loading guest reviews…
            <Skeleton lines={3} />
            <Skeleton lines={3} />
          </div>
        ) : null}

        {list.data && list.error && friendly ? (
          <Alert
            variant="error"
            title="These reviews may be out of date"
            hint={friendly.hint}
            onRetry={friendly.retryable ? () => void list.mutate() : undefined}
          >
            {friendly.message}
          </Alert>
        ) : null}

        {list.data && list.data.reviewCount === 0 ? (
          <EmptyState
            title="No reviews yet"
            description="Guest reviews will appear here after a stay is completed."
          />
        ) : null}

        {list.data && list.data.reviewCount > 0 ? (
          <>
            <ul className={styles.reviewList}>
              {list.data.reviews.items.map((review) => (
                <HotelModeratorReviewItem key={review.id} review={review} onReply={saveReply} />
              ))}
            </ul>
            {list.data.reviews.totalPages > 1 ? (
              <Pagination {...list.data.reviews} onPageChange={setPage} />
            ) : null}
          </>
        ) : null}
      </section>
    </>
  );
}

function HotelModeratorReviewItem({
  review,
  onReply,
}: {
  review: HotelReview;
  onReply: (reviewId: string, reply: string) => Promise<HotelReview>;
}) {
  const replyId = useId();
  const [reply, setReply] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<ReturnType<typeof toFriendlyError> | null>(null);
  const [savedReview, setSavedReview] = useState<HotelReview | null>(null);
  const replyError = error?.fieldErrors.reply;
  const currentReview = savedReview ?? review;

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const saved = await onReply(review.id, reply);
      setSavedReview(saved);
    } catch (reason) {
      setError(toFriendlyError(reason));
    } finally {
      setSaving(false);
    }
  };

  return (
    <li className={styles.reviewCard}>
      <article>
        <header className={styles.reviewHeader}>
          <h2>{currentReview.authorName}</h2>
          <time dateTime={currentReview.createdAt}>
            {formatInZone(currentReview.createdAt, 'UTC', { dateOnly: true })}
          </time>
        </header>
        <p className={styles.reviewRating} aria-label={`${currentReview.rating} out of 5 stars`}>
          {currentReview.rating} out of 5 stars
        </p>
        <p className={styles.reviewComment}>{currentReview.comment || 'No written review.'}</p>

        {currentReview.reply ? (
          <div className={styles.reviewReply}>
            <strong>Hotel reply</strong>
            <p>{currentReview.reply}</p>
          </div>
        ) : (
          <form className={styles.replyForm} onSubmit={submit}>
            <label className="field-label" htmlFor={replyId}>Your reply</label>
            <textarea
              id={replyId}
              className="field-input"
              aria-label={`Reply to ${currentReview.authorName}'s review`}
              aria-invalid={replyError ? true : undefined}
              aria-describedby={replyError ? `${replyId}-error` : undefined}
              maxLength={REPLY_MAX_LENGTH}
              required
              rows={4}
              value={reply}
              onChange={(event) => {
                setReply(event.target.value);
                setError(null);
              }}
            />
            {replyError ? (
              <span className="field-error" id={`${replyId}-error`}>{replyError}</span>
            ) : null}
            {error && !error.fieldErrors.reply ? (
              <Alert
                variant="error"
                title="Could not save reply"
                hint={error.status === 409 ? 'Each review accepts one reply only.' : error.hint}
              >
                {error.message}
              </Alert>
            ) : null}
            <button className="btn btn-primary" type="submit" disabled={!reply.trim() || saving}>
              {saving ? 'Sending…' : `Send reply to ${currentReview.authorName}`}
            </button>
          </form>
        )}
      </article>
    </li>
  );
}
