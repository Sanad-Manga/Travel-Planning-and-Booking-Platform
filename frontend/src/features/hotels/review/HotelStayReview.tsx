'use client';

import { useState } from 'react';
import { createHotelReview, deleteHotelReview, updateHotelReview, type StayReview } from '@/api/hotelReviews';
import { Alert } from '@/components/Alert';
import { useConfirm } from '@/components/ConfirmProvider';
import { useToast } from '@/components/ToastProvider';
import { ApiError } from '@/lib/api';
import { toFriendlyError } from '@/lib/apiError';
import { formatInZone } from '@/lib/formatInZone';
import { ReviewForm } from './ReviewForm';
import { EMPTY_REVIEW, formToNewReview, formToReviewUpdate, reviewToForm, type ReviewFormValues } from './reviewFormRules';
import styles from './review.module.css';

export interface HotelStayReviewProps {
  bookingId: string;
  /** The review this stay already has, when the backend sends it; null otherwise. */
  initialReview: StayReview | null;
  /** Called after any change, so the reservation page can reload its data. */
  onChanged?: () => void;
}

/**
 * HTL-23: on a completed stay, write one review (1-5 stars and optional text), then edit or delete it.
 * The page shows this section only for a COMPLETED reservation; the backend checks that again.
 */
export function HotelStayReview({ bookingId, initialReview, onChanged }: HotelStayReviewProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [review, setReview] = useState<StayReview | null>(initialReview);
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // HTL-23: one review per reservation. A 409 on create means it exists, but this page does not know it yet.
  const [alreadyReviewed, setAlreadyReviewed] = useState(false);

  async function create(values: ReviewFormValues) {
    try {
      const created = await createHotelReview(bookingId, formToNewReview(values));
      setReview(created);
      toast.success('Thank you. Your review is published.');
      onChanged?.();
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 409) {
        setAlreadyReviewed(true);
        return;
      }
      throw error; // ReviewForm shows every other failure next to the form
    }
  }

  async function update(values: ReviewFormValues) {
    if (!review) return;
    const updated = await updateHotelReview(review.id, formToReviewUpdate(values));
    setReview(updated);
    setEditing(false);
    toast.success('Your review is updated.');
    onChanged?.();
  }

  async function remove() {
    if (!review) return;
    if (!(await confirm({
      title: 'Delete your review?',
      message: 'Your rating and review are removed from the hotel page. You can write a new one afterwards.',
      confirmLabel: 'Delete review',
      destructive: true,
    }))) return;
    setDeleting(true);
    setProblem(null);
    try {
      await deleteHotelReview(review.id);
      setReview(null);
      toast.success('Your review is deleted.');
      onChanged?.();
    } catch (error) {
      setProblem(toFriendlyError(error).message);
    } finally {
      setDeleting(false);
    }
  }

  let body;
  if (review && !editing) {
    body = (
      <>
        <p className={styles.ownStars}>
          <span aria-hidden="true">{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span>
          <span className={styles.starLabel}>{review.rating} out of 5 stars</span>
        </p>
        {review.comment ? <p className={styles.comment}>{review.comment}</p> : <p className={styles.muted}>No written review.</p>}
        <p className={styles.muted}>Written <time dateTime={review.createdAt}>{formatInZone(review.createdAt, 'UTC', { dateOnly: true })}</time></p>
        <div className={styles.actions}>
          <button type="button" className="btn" disabled={deleting} onClick={() => { setProblem(null); setEditing(true); }}>Edit review</button>
          <button type="button" className="btn btn-danger" disabled={deleting} onClick={() => void remove()}>Delete review</button>
        </div>
      </>
    );
  } else if (review) {
    body = <ReviewForm key={`edit-${review.id}`} defaultValues={reviewToForm(review)} submitLabel="Save review"
      onSave={update} onCancel={() => setEditing(false)} />;
  } else if (alreadyReviewed) {
    body = <Alert variant="info">You have already reviewed this stay. Each stay can have one review.</Alert>;
  } else {
    body = (
      <>
        <p className={styles.muted}>How was your stay? Your rating counts towards the hotel&apos;s average.</p>
        <ReviewForm key="new" defaultValues={EMPTY_REVIEW} submitLabel="Submit review" onSave={create} />
      </>
    );
  }

  return (
    <section className={`card ${styles.section}`} aria-labelledby="stay-review-heading">
      <h2 id="stay-review-heading">{review ? 'Your review' : 'Review your stay'}</h2>
      {problem ? <Alert variant="error">{problem}</Alert> : null}
      {body}
    </section>
  );
}
