'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useId, useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import type { HotelProfile, HotelProfileUpdate, HotelProfileUpdateResponse } from '@/api/hotels';
import { updateHotelProfile } from '@/api/hotels';
import { Alert } from '@/components/Alert';
import { CityPicker, CountryPicker } from '@/components/pickers';
import { FormActions } from '@/components/FormActions';
import { SelectField } from '@/components/SelectField';
import { TextField } from '@/components/TextField';
import { useToast } from '@/components/ToastProvider';
import { toFriendlyError, type FriendlyError } from '@/lib/apiError';
import { applyApiErrors } from '@/lib/formErrors';
import styles from './hotelModerator.module.css';

const MAX_AMENITIES = 30;
const MAX_AMENITY_LENGTH = 50;

function parseAmenities(value: string): string[] {
  const seen = new Set<string>();
  return value
    .split(/[,\n]/)
    .map((item) => item.trim())
    .filter((item) => {
      if (!item) return false;
      const key = item.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
}

const schema = z.object({
  name: z.string().trim().min(1, 'Enter a hotel name.').max(100, 'Use at most 100 characters.'),
  address: z.string().trim().min(1, 'Enter a street address.').max(200, 'Use at most 200 characters.'),
  countryCode: z.string().min(1, 'Choose a country.'),
  cityId: z.string().min(1, 'Choose a city.').max(50, 'Choose a valid city.'),
  description: z.string().trim().min(1, 'Enter a hotel description.').max(2000, 'Use at most 2,000 characters.'),
  starRating: z.coerce.number().int('Choose a whole number of stars.').min(1).max(5),
  amenities: z
    .string()
    .transform(parseAmenities)
    .refine((items) => items.length <= MAX_AMENITIES, `Enter no more than ${MAX_AMENITIES} amenities.`)
    .refine((items) => items.every((item) => item.length <= MAX_AMENITY_LENGTH), 'Each amenity must be 50 characters or fewer.'),
});

type Input = z.input<typeof schema>;
type Values = z.output<typeof schema>;
const SERVER_FIELDS = ['name', 'address', 'cityId', 'description', 'starRating', 'amenities'] as const;

export function HotelProfileForm({
  hotel,
  onSaved,
}: {
  hotel: HotelProfile;
  onSaved: (updated: HotelProfileUpdateResponse) => Promise<unknown>;
}) {
  const toast = useToast();
  const descriptionId = useId();
  const amenitiesId = useId();
  const descriptionErrorId = `${descriptionId}-error`;
  const amenitiesHintId = `${amenitiesId}-hint`;
  const amenitiesErrorId = `${amenitiesId}-error`;
  const [formError, setFormError] = useState<FriendlyError | null>(null);
  const {
    register,
    control,
    handleSubmit,
    setError,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<Input, unknown, Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: hotel.name,
      address: hotel.address,
      countryCode: hotel.countryCode,
      cityId: hotel.cityId,
      description: hotel.description,
      starRating: hotel.starRating,
      amenities: hotel.amenities.join(', '),
    },
  });
  const countryCode = useWatch({ control, name: 'countryCode' });

  const submit = handleSubmit(async (values) => {
    setFormError(null);
    const body: HotelProfileUpdate = {
      name: values.name,
      address: values.address,
      cityId: values.cityId,
      description: values.description,
      starRating: values.starRating,
      amenities: values.amenities,
    };
    try {
      const updated = await updateHotelProfile(hotel.id, body);
      await onSaved(updated);
    } catch (error) {
      const remaining = applyApiErrors(error, setError, SERVER_FIELDS);
      if (remaining !== null) setFormError(toFriendlyError(error));
      return;
    }
    toast.success('Hotel profile saved.');
  });

  return (
    <form className="auth-form" onSubmit={(event) => void submit(event)} noValidate>
      {formError ? (
        <Alert
          variant="error"
          hint={formError.hint}
          onRetry={formError.retryable ? () => void submit() : undefined}
        >
          {formError.message}
        </Alert>
      ) : null}
      <div className={styles.formGrid}>
        <TextField label="Hotel name" required maxLength={100} error={errors.name?.message} {...register('name')} />
        <TextField label="Street address" required maxLength={200} error={errors.address?.message} {...register('address')} />
        <Controller
          control={control}
          name="countryCode"
          render={({ field }) => (
            <CountryPicker
              label="Country"
              required
              name={field.name}
              value={field.value}
              onChange={(value) => {
                field.onChange(value);
                setValue('cityId', '', { shouldDirty: true, shouldValidate: true });
              }}
              error={errors.countryCode?.message}
            />
          )}
        />
        <Controller
          control={control}
          name="cityId"
          render={({ field }) => (
            <CityPicker
              label="City"
              required
              countryCode={countryCode || undefined}
              name={field.name}
              value={field.value}
              onChange={field.onChange}
              error={errors.cityId?.message}
              disabled={!countryCode}
            />
          )}
        />
        <SelectField label="Star class" required error={errors.starRating?.message} {...register('starRating')}>
          <option value="">Choose a star class</option>
          {[1, 2, 3, 4, 5].map((stars) => (
            <option key={stars} value={stars}>
              {stars} {stars === 1 ? 'star' : 'stars'}
            </option>
          ))}
        </SelectField>
        <div className={`field ${styles.formWide}`}>
          <label className="field-label" htmlFor={descriptionId}>
            Description <span className="field-required" aria-hidden="true">*</span>
          </label>
          <textarea
            id={descriptionId}
            className="field-input"
            rows={5}
            maxLength={2000}
            required
            aria-invalid={errors.description ? true : undefined}
            aria-describedby={errors.description ? descriptionErrorId : undefined}
            {...register('description')}
          />
          {errors.description?.message ? (
            <p id={descriptionErrorId} className="field-error">{errors.description.message}</p>
          ) : null}
        </div>
        <div className={`field ${styles.formWide}`}>
          <label className="field-label" htmlFor={amenitiesId}>Amenities</label>
          <p id={amenitiesHintId} className="field-hint">Separate amenities with commas or new lines; up to 30.</p>
          <textarea
            id={amenitiesId}
            className="field-input"
            rows={3}
            aria-invalid={errors.amenities ? true : undefined}
            aria-describedby={[amenitiesHintId, errors.amenities ? amenitiesErrorId : null].filter(Boolean).join(' ')}
            {...register('amenities')}
          />
          {errors.amenities?.message ? (
            <p id={amenitiesErrorId} className="field-error">{errors.amenities.message}</p>
          ) : null}
        </div>
      </div>
      <FormActions primaryLabel="Save profile" submitting={isSubmitting} submittingLabel="Saving profile…" cancelHref="/hotel" />
    </form>
  );
}
