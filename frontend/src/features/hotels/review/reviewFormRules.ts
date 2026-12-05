import { z } from 'zod';
import { HOTEL_REVIEW_MAX_LENGTH, type StayReview } from '@/api/hotelReviews';

/** HTL-23: a rating from 1 to 5 is required; the written review is optional, at most 1000 characters. */
export const reviewFormSchema = z.object({
  rating: z.string().refine((value) => ['1', '2', '3', '4', '5'].includes(value), 'Choose a rating from 1 to 5 stars.'),
  comment: z.string().max(HOTEL_REVIEW_MAX_LENGTH, `Use at most ${HOTEL_REVIEW_MAX_LENGTH} characters.`),
});

export type ReviewFormValues = z.infer<typeof reviewFormSchema>;

export const EMPTY_REVIEW: ReviewFormValues = { rating: '', comment: '' };

export function reviewToForm(review: StayReview): ReviewFormValues {
  return { rating: String(review.rating), comment: review.comment ?? '' };
}

/** The create body: a blank written review is left out, so the backend stores none. */
export function formToNewReview(values: ReviewFormValues): { rating: number; comment?: string } {
  const comment = values.comment.trim();
  return comment ? { rating: Number(values.rating), comment } : { rating: Number(values.rating) };
}

/** The edit body: always sends the comment, so clearing the text removes the written review. */
export function formToReviewUpdate(values: ReviewFormValues): { rating: number; comment: string } {
  return { rating: Number(values.rating), comment: values.comment.trim() };
}
