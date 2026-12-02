'use client';

import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/Alert';
import { FormActions } from '@/components/FormActions';
import { SelectField } from '@/components/SelectField';
import { TextField } from '@/components/TextField';
import { useToast } from '@/components/ToastProvider';
import type { FriendlyError } from '@/lib/apiError';
import { addCabin, updateCabin, type Cabin } from '../api';
import { CABIN_CLASSES, CABIN_LABELS, centsToPrice, EMPTY_CABIN, priceToCents, validateCabin, type CabinFormErrors, type CabinFormValues } from '../cabinForm';
import { splitErrors } from '../fieldErrors';

const FIELDS = ['cabinClass', 'totalSeats', 'priceCents', 'freeBags', 'maxBagWeightKg'] as const;

interface Props {
  flightId: string;
  /** Present when editing; absent when adding a cabin. */
  cabin?: Cabin;
  /** Classes the flight already has: they cannot be added twice. */
  takenClasses: string[];
  currency: string;
  onDone: () => void;
  onCancel: () => void;
}

/** FLT-04: add a cabin to a flight, or change one. The price is typed in whole currency units and sent as cents. */
export function CabinForm({ flightId, cabin, takenClasses, currency, onDone, onCancel }: Props) {
  const toast = useToast();
  const [values, setValues] = useState<CabinFormValues>(
    cabin
      ? { cabinClass: cabin.cabinClass, totalSeats: String(cabin.totalSeats), price: centsToPrice(cabin.priceCents), freeBags: String(cabin.freeBags), maxBagWeightKg: String(cabin.maxBagWeightKg) }
      : EMPTY_CABIN,
  );
  const [errors, setErrors] = useState<CabinFormErrors>({});
  const [formError, setFormError] = useState<FriendlyError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const set = (field: keyof CabinFormValues) => (value: string) => setValues((current) => ({ ...current, [field]: value }));

  async function submit() {
    const problems = validateCabin(values, { classRequired: !cabin });
    setErrors(problems);
    setFormError(null);
    if (Object.keys(problems).length > 0) return;
    const body = {
      totalSeats: Number(values.totalSeats),
      priceCents: priceToCents(values.price) as number,
      freeBags: Number(values.freeBags),
      maxBagWeightKg: Number(values.maxBagWeightKg),
    };
    setSubmitting(true);
    try {
      if (cabin) await updateCabin(flightId, cabin.id, body);
      else await addCabin(flightId, { ...body, cabinClass: values.cabinClass as Cabin['cabinClass'] });
      toast.success(cabin ? 'Cabin updated.' : 'Cabin added.');
      onDone();
    } catch (error) {
      const split = splitErrors(error, FIELDS);
      const mapped: CabinFormErrors = { ...split.fields };
      if (split.fields.priceCents) mapped.price = split.fields.priceCents;
      setErrors(mapped);
      setFormError(split.form);
    } finally {
      setSubmitting(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void submit();
  }

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate aria-label={cabin ? 'Edit cabin' : 'Add cabin'}>
      {formError ? (
        <Alert variant="error" hint={formError.hint} onRetry={formError.retryable ? () => void submit() : undefined}>
          {formError.message}
        </Alert>
      ) : null}
      {cabin ? (
        <p>Cabin class: {CABIN_LABELS[cabin.cabinClass]}</p>
      ) : (
        <SelectField label="Cabin class" required value={values.cabinClass} onChange={(event) => set('cabinClass')(event.target.value)} error={errors.cabinClass}>
          <option value="">Choose a class</option>
          {CABIN_CLASSES.map((name) => (
            <option key={name} value={name} disabled={takenClasses.includes(name)}>
              {CABIN_LABELS[name]}
              {takenClasses.includes(name) ? ' (already added)' : ''}
            </option>
          ))}
        </SelectField>
      )}
      <TextField
        label="Seats"
        inputMode="numeric"
        hint={cabin ? `${cabin.bookedSeats + cabin.heldSeats} seats are booked or held, so the total cannot go below that.` : undefined}
        required
        value={values.totalSeats}
        onChange={(event) => set('totalSeats')(event.target.value)}
        error={errors.totalSeats}
      />
      <TextField label={`Price per passenger (${currency})`} inputMode="decimal" hint="For example 450 or 450.50." required value={values.price} onChange={(event) => set('price')(event.target.value)} error={errors.price} />
      <TextField label="Free bags" inputMode="numeric" required value={values.freeBags} onChange={(event) => set('freeBags')(event.target.value)} error={errors.freeBags} />
      <TextField label="Maximum weight per bag (kg)" inputMode="numeric" required value={values.maxBagWeightKg} onChange={(event) => set('maxBagWeightKg')(event.target.value)} error={errors.maxBagWeightKg} />
      <FormActions primaryLabel={cabin ? 'Save cabin' : 'Add cabin'} submitting={submitting} submittingLabel="Saving…" onCancel={onCancel} />
    </form>
  );
}
