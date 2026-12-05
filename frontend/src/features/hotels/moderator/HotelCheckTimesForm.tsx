'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { HotelPolicies } from '@/api/hotels';
import { updateHotelPolicies } from '@/api/hotels';
import { Alert } from '@/components/Alert';
import { FormActions } from '@/components/FormActions';
import { TextField } from '@/components/TextField';
import { useToast } from '@/components/ToastProvider';
import { toFriendlyError, type FriendlyError } from '@/lib/apiError';
import { applyApiErrors } from '@/lib/formErrors';

// Same rule as the backend (HOTEL_TIME_OF_DAY_PATTERN): 24-hour HH:mm, two digits each ("9:00" is rejected).
const TIME_OF_DAY = /^([01]\d|2[0-3]):[0-5]\d$/;

const timeField = (label: string) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${label} time.`)
    .regex(TIME_OF_DAY, 'Use 24-hour time, like 14:00.');

const schema = z.object({
  checkInTime: timeField('check-in'),
  checkOutTime: timeField('check-out'),
});

type Values = z.infer<typeof schema>;
const SERVER_FIELDS = ['checkInTime', 'checkOutTime'] as const;

/** HTL-09: the standard check-in and check-out times. Both are required: the API cannot clear a time once set. */
export function HotelCheckTimesForm({
  hotelId,
  policies,
  onSaved,
}: {
  hotelId: string;
  policies: HotelPolicies;
  onSaved: (updated: HotelPolicies) => Promise<unknown>;
}) {
  const toast = useToast();
  const [formError, setFormError] = useState<FriendlyError | null>(null);
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      checkInTime: policies.checkInTime ?? '',
      checkOutTime: policies.checkOutTime ?? '',
    },
  });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    try {
      const updated = await updateHotelPolicies(hotelId, values);
      await onSaved(updated);
    } catch (error) {
      const remaining = applyApiErrors(error, setError, SERVER_FIELDS);
      if (remaining !== null) setFormError(toFriendlyError(error));
      return;
    }
    toast.success('Check-in and check-out times saved.');
  });

  return (
    <form className="auth-form" onSubmit={(event) => void submit(event)} noValidate>
      {formError ? (
        <Alert variant="error" hint={formError.hint} onRetry={formError.retryable ? () => void submit() : undefined}>
          {formError.message}
        </Alert>
      ) : null}
      <TextField
        label="Standard check-in time"
        type="time"
        required
        step={60}
        error={errors.checkInTime?.message}
        {...register('checkInTime')}
      />
      <TextField
        label="Standard check-out time"
        type="time"
        required
        step={60}
        error={errors.checkOutTime?.message}
        {...register('checkOutTime')}
      />
      <FormActions primaryLabel="Save times" submitting={isSubmitting} submittingLabel="Saving times…" cancelHref="/hotel" />
    </form>
  );
}
