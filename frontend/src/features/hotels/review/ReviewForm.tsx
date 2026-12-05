'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { HOTEL_REVIEW_MAX_LENGTH } from '@/api/hotelReviews';
import { Alert } from '@/components/Alert';
import { FormActions } from '@/components/FormActions';
import { ApiError } from '@/lib/api';
import { toFriendlyError, type FriendlyError } from '@/lib/apiError';
import { applyApiErrors } from '@/lib/formErrors';
import { reviewFormSchema, type ReviewFormValues } from './reviewFormRules';
import styles from './review.module.css';

export interface ReviewFormProps {
  defaultValues: ReviewFormValues;
  submitLabel: string;
  onSave: (values: ReviewFormValues) => Promise<void>;
  onCancel?: () => void;
}

/** HTL-23: 1 to 5 stars (required) and an optional written review of at most 1000 characters. */
export function ReviewForm({ defaultValues, submitLabel, onSave, onCancel }: ReviewFormProps) {
  const id = useId();
  const { register, handleSubmit, setError, control, formState: { errors, isSubmitting } } = useForm<ReviewFormValues>({
    resolver: zodResolver(reviewFormSchema),
    defaultValues,
  });
  const comment = useWatch({ control, name: 'comment' }) ?? '';
  const [banner, setBanner] = useState<FriendlyError | null>(null);

  const submit = handleSubmit(async (values) => {
    setBanner(null);
    try {
      await onSave(values);
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 400 && error.details.length > 0) {
        const rest = applyApiErrors(error, setError, ['rating', 'comment']);
        if (rest) setBanner({ message: rest, hint: 'Check your review and try again.', fieldErrors: {}, retryable: false });
      } else {
        setBanner(toFriendlyError(error));
      }
    }
  });

  return (
    <form className={styles.form} noValidate onSubmit={(event) => void submit(event)}>
      {banner ? <Alert variant="error" hint={banner.hint}>{banner.message}</Alert> : null}
      <fieldset className={styles.rating} aria-describedby={errors.rating ? `${id}-rating-error` : undefined}>
        <legend className="field-label">Your rating<span className="field-required" aria-hidden="true">*</span></legend>
        <div className={styles.stars}>
          {[1, 2, 3, 4, 5].map((stars) => (
            <label key={stars} className={styles.star}>
              <input type="radio" value={String(stars)} {...register('rating')} />
              <span aria-hidden="true">{'★'.repeat(stars)}</span>
              <span className={styles.starLabel}>{stars} {stars === 1 ? 'star' : 'stars'}</span>
            </label>
          ))}
        </div>
        {errors.rating ? <p id={`${id}-rating-error`} className="field-error">{errors.rating.message}</p> : null}
      </fieldset>
      <div className="field">
        <label className="field-label" htmlFor={`${id}-comment`}>Your review (optional)</label>
        <textarea id={`${id}-comment`} className="field-input" rows={5} maxLength={HOTEL_REVIEW_MAX_LENGTH}
          aria-invalid={errors.comment ? true : undefined}
          aria-describedby={`${id}-count${errors.comment ? ` ${id}-comment-error` : ''}`}
          {...register('comment')} />
        <p id={`${id}-count`} className="field-hint">{comment.length}/{HOTEL_REVIEW_MAX_LENGTH} characters</p>
        {errors.comment ? <p id={`${id}-comment-error`} className="field-error">{errors.comment.message}</p> : null}
      </div>
      <FormActions primaryLabel={submitLabel} submitting={isSubmitting} submittingLabel="Saving review" onCancel={onCancel} />
    </form>
  );
}
