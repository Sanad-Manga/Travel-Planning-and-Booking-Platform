'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import type { DateRange } from '@/api/rooms';
import { Alert } from '@/components/Alert';
import { FormActions } from '@/components/FormActions';
import { TextField } from '@/components/TextField';
import { ApiError } from '@/lib/api';
import { toFriendlyError, type FriendlyError } from '@/lib/apiError';
import { applyApiErrors } from '@/lib/formErrors';
import { dateRangeSchema, type DateRangeValues } from './roomFormRules';
import styles from './rooms.module.css';

export interface DateRangeFormProps {
  submitLabel: string;
  startLabel: string;
  endLabel: string;
  endHint: string;
  /** What a 409 means for this action, in plain words. */
  conflictMessage: string;
  defaultValues?: DateRange;
  onSave: (range: DateRange) => Promise<void>;
  onCancel?: () => void;
}

/** A start and end date for HTL-04 availability, HTL-05 range changes and HTL-06 blocks. Clears itself after a new range is saved. */
export function DateRangeForm({ submitLabel, startLabel, endLabel, endHint, conflictMessage, defaultValues, onSave, onCancel }: DateRangeFormProps) {
  const { register, handleSubmit, setError, reset, formState: { errors, isSubmitting } } = useForm<DateRangeValues>({
    resolver: zodResolver(dateRangeSchema),
    defaultValues: defaultValues ?? { startDate: '', endDate: '' },
  });
  const [banner, setBanner] = useState<FriendlyError | null>(null);

  const submit = handleSubmit(async (values) => {
    setBanner(null);
    try {
      await onSave(values);
      if (!defaultValues) reset({ startDate: '', endDate: '' });
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 409) {
        setBanner({ message: conflictMessage, hint: error.message, fieldErrors: {}, retryable: false });
      } else if (error instanceof ApiError && error.statusCode === 400 && error.details.length > 0) {
        const rest = applyApiErrors(error, setError, ['startDate', 'endDate']);
        if (rest) setBanner({ message: rest, hint: 'Check the dates and try again.', fieldErrors: {}, retryable: false });
      } else {
        setBanner(toFriendlyError(error));
      }
    }
  });

  return (
    <form className={styles.rangeForm} noValidate onSubmit={(event) => void submit(event)}>
      {banner ? <Alert variant="error" hint={banner.hint}>{banner.message}</Alert> : null}
      <div className={styles.rangeFields}>
        <TextField label={startLabel} type="date" required error={errors.startDate?.message} {...register('startDate')} />
        <TextField label={endLabel} type="date" required hint={endHint} error={errors.endDate?.message} {...register('endDate')} />
      </div>
      <FormActions primaryLabel={submitLabel} submitting={isSubmitting} submittingLabel="Saving dates" onCancel={onCancel} />
    </form>
  );
}
