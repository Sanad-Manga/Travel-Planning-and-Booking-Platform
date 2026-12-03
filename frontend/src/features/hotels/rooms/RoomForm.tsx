'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { ROOM_NAME_MAX_LENGTH, ROOM_TYPE_MAX_LENGTH } from '@/api/rooms';
import { Alert } from '@/components/Alert';
import { FormActions } from '@/components/FormActions';
import { TextField } from '@/components/TextField';
import { ApiError } from '@/lib/api';
import { toFriendlyError, type FriendlyError } from '@/lib/apiError';
import { applyApiErrors } from '@/lib/formErrors';
import { roomFormSchema, type RoomFormValues } from './roomFormRules';

const FIELDS = ['name', 'type', 'beds', 'maxOccupancy', 'price'] as const;

/** The backend names the price `pricePerNightCents`; the form shows it as `price`. */
function onFormFields(error: ApiError): ApiError {
  return new ApiError(error.statusCode, error.message,
    error.details.map(({ field, message }) => ({ field: field === 'pricePerNightCents' ? 'price' : field, message })));
}

export interface RoomFormProps {
  defaultValues: RoomFormValues;
  /** Name and type are fixed after a room is created (the backend only edits beds, guests and price). */
  editing?: boolean;
  submitLabel: string;
  /** Shown next to the price when known (taken from the rooms the backend returns). */
  currency?: string;
  onSave: (values: RoomFormValues) => Promise<void>;
  onCancel?: () => void;
}

/** HTL-03 add a room / HTL-05 edit beds, guests and price. Checked before sending; backend errors shown on the fields. */
export function RoomForm({ defaultValues, editing = false, submitLabel, currency, onSave, onCancel }: RoomFormProps) {
  const { register, handleSubmit, setError, formState: { errors, isSubmitting } } = useForm<RoomFormValues>({
    resolver: zodResolver(roomFormSchema),
    defaultValues,
  });
  const [banner, setBanner] = useState<FriendlyError | null>(null);

  const submit = handleSubmit(async (values) => {
    setBanner(null);
    try {
      await onSave(values);
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 409) {
        // HTL-03: the room number or name must be unique within the hotel.
        setError('name', { type: 'server', message: 'A room with this number or name already exists in your hotel.' });
      } else if (error instanceof ApiError && error.statusCode === 400 && error.details.length > 0) {
        const rest = applyApiErrors(onFormFields(error), setError, FIELDS);
        if (rest) setBanner({ message: rest, hint: 'Check what you entered and try again.', fieldErrors: {}, retryable: false });
      } else {
        setBanner(toFriendlyError(error));
      }
    }
  });

  return (
    <form className="auth-form" noValidate onSubmit={(event) => void submit(event)}>
      {banner ? <Alert variant="error" hint={banner.hint}>{banner.message}</Alert> : null}
      <TextField label="Room number or name" required maxLength={ROOM_NAME_MAX_LENGTH} readOnly={editing}
        hint={editing ? 'Cannot be changed after the room is created.' : 'Unique within your hotel, e.g. 101 or Sea View Suite.'}
        error={errors.name?.message} {...register('name')} />
      <TextField label="Room type" required maxLength={ROOM_TYPE_MAX_LENGTH} readOnly={editing}
        hint={editing ? 'Cannot be changed after the room is created.' : 'e.g. Single, Double, Suite.'}
        error={errors.type?.message} {...register('type')} />
      <TextField label="Beds" required inputMode="numeric" error={errors.beds?.message} {...register('beds')} />
      <TextField label="Maximum guests" required inputMode="numeric" hint="At least 1."
        error={errors.maxOccupancy?.message} {...register('maxOccupancy')} />
      <TextField label={currency ? `Price per night (${currency})` : 'Price per night'} required inputMode="decimal" hint="More than 0, e.g. 85 or 85.50."
        error={errors.price?.message} {...register('price')} />
      <FormActions primaryLabel={submitLabel} submitting={isSubmitting} submittingLabel="Saving room"
        onCancel={onCancel} cancelLabel="Cancel" />
    </form>
  );
}
