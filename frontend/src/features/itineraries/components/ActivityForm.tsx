'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useEffect, useId, useState } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { Alert } from '@/components/Alert';
import { TextField } from '@/components/TextField';
import { ApiError } from '@/lib/api';
import { toFriendlyError, type FriendlyError } from '@/lib/apiError';
import { applyApiErrors } from '@/lib/formErrors';
import { ACTIVITY_DESCRIPTION_MAX_LENGTH, ACTIVITY_NAME_MAX_LENGTH, activityFormSchema, type ActivityFormValues } from '../activityForm';

const FIELDS = ['name', 'description', 'time', 'cost'] as const;

interface ActivityFormProps {
  /** Names the form for screen readers and tests: "Add activity to day 2". */
  label: string;
  defaultValues: ActivityFormValues;
  /** The platform currency the cost is entered in, once it is known. */
  currency?: string;
  submitLabel: string;
  /** Saves the values. A rejection is shown on the form. */
  onSave: (values: ActivityFormValues) => Promise<void>;
  onCancel: () => void;
  /** Told about every change, so the editor can keep an unsaved draft. */
  onDraftChange: (draft: ActivityFormValues) => void;
}

/** The backend calls the cost `costCents`; the form's box is `cost`. */
function onFormFields(error: ApiError): ApiError {
  return new ApiError(
    error.statusCode,
    error.message,
    error.details.map(({ field, message }) => ({ field: field === 'costCents' ? 'cost' : field, message })),
  );
}

/** ITN-10: an activity's name, description, optional time and optional cost. */
export function ActivityForm({ label, defaultValues, currency, submitLabel, onSave, onCancel, onDraftChange }: ActivityFormProps) {
  const descriptionId = useId();
  const descriptionErrorId = useId();
  const { register, control, handleSubmit, setError, setFocus, formState } = useForm<ActivityFormValues>({
    resolver: zodResolver(activityFormSchema),
    defaultValues,
  });
  const { errors, isSubmitting } = formState;
  const [banner, setBanner] = useState<FriendlyError | null>(null);
  const [name = '', description = '', time = '', cost = ''] = useWatch({ control, name: [...FIELDS] });

  useEffect(() => setFocus('name'), [setFocus]);

  useEffect(() => {
    onDraftChange({ name, description, time, cost });
  }, [name, description, time, cost, onDraftChange]);

  const submit = handleSubmit(async (values) => {
    setBanner(null);
    try {
      await onSave(values);
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 400 && error.details.length > 0) {
        const rest = applyApiErrors(onFormFields(error), setError, FIELDS);
        if (rest) setBanner({ message: rest, hint: 'Check what you entered and try again.', fieldErrors: {}, retryable: false });
      } else {
        setBanner(toFriendlyError(error));
      }
    }
  });

  return (
    <form className="activity-form" aria-label={label} noValidate onSubmit={(event) => void submit(event)}>
      {banner ? (
        <Alert variant="error" hint={banner.hint} onRetry={banner.retryable ? () => void submit() : undefined}>
          {banner.message}
        </Alert>
      ) : null}
      <TextField label="Name" required maxLength={ACTIVITY_NAME_MAX_LENGTH} error={errors.name?.message} {...register('name')} />
      <div className="field">
        <label className="field-label" htmlFor={descriptionId}>
          Description
        </label>
        <textarea
          id={descriptionId}
          className="field-input"
          rows={3}
          maxLength={ACTIVITY_DESCRIPTION_MAX_LENGTH}
          aria-invalid={errors.description ? true : undefined}
          aria-describedby={errors.description ? descriptionErrorId : undefined}
          {...register('description')}
        />
        {errors.description ? (
          <p id={descriptionErrorId} className="field-error">
            {errors.description.message}
          </p>
        ) : null}
      </div>
      <div className="activity-form-pair">
        <TextField label="Time" type="time" error={errors.time?.message} {...register('time')} />
        <TextField
          label={currency ? `Cost in ${currency}` : 'Cost'}
          inputMode="decimal"
          autoComplete="off"
          error={errors.cost?.message}
          {...register('cost')}
        />
      </div>
      <p className="field-hint">Time and cost are optional. Enter 0 for a free activity.</p>
      <div className="row-actions">
        <button type="submit" className="btn" disabled={isSubmitting} aria-busy={isSubmitting || undefined}>
          {isSubmitting ? 'Saving…' : submitLabel}
        </button>
        <button type="button" className="btn" disabled={isSubmitting} onClick={onCancel}>
          Cancel
        </button>
      </div>
    </form>
  );
}
