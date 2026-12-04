'use client';

import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/Alert';
import { FormActions } from '@/components/FormActions';
import { TextField } from '@/components/TextField';
import { useToast } from '@/components/ToastProvider';
import { toFriendlyError, type FriendlyError } from '@/lib/apiError';
import { formatMoney } from '@/lib/formatMoney';
import { setBaggagePolicy, type BaggagePolicy } from '../api';
import { validateBaggage, type BaggageFormErrors } from '../baggageForm';
import { centsToPrice, priceToCents } from '../cabinForm';

/** FLT-08: set the price of an extra bag and how many a passenger may add. Saving replaces the whole policy. */
export function BaggagePolicyForm({ airlineId, current }: { airlineId: string; current?: Pick<BaggagePolicy, 'extraBagPriceCents' | 'maxExtraBags'> }) {
  const toast = useToast();
  const [values, setValues] = useState(
    current ? { price: centsToPrice(current.extraBagPriceCents), maxExtraBags: String(current.maxExtraBags) } : { price: '', maxExtraBags: '' },
  );
  const [errors, setErrors] = useState<BaggageFormErrors>({});
  const [formError, setFormError] = useState<FriendlyError | null>(null);
  const [saved, setSaved] = useState<BaggagePolicy | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    const problems = validateBaggage(values);
    setErrors(problems);
    setFormError(null);
    if (Object.keys(problems).length > 0) return;
    setSubmitting(true);
    try {
      const policy = await setBaggagePolicy(airlineId, { extraBagPriceCents: priceToCents(values.price) as number, maxExtraBags: Number(values.maxExtraBags) });
      setSaved(policy);
      toast.success('Baggage policy saved.');
    } catch (error) {
      const friendly = toFriendlyError(error);
      const price = friendly.fieldErrors.extraBagPriceCents;
      const maxExtraBags = friendly.fieldErrors.maxExtraBags;
      setErrors({ price, maxExtraBags });
      setFormError(price || maxExtraBags ? null : friendly);
    } finally {
      setSubmitting(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void submit();
  }

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate aria-label="Baggage policy">
      {formError ? (
        <Alert variant="error" hint={formError.hint} onRetry={formError.retryable ? () => void submit() : undefined}>
          {formError.message}
        </Alert>
      ) : null}
      <Alert variant="info">Saving replaces your whole current baggage policy, so enter both values.</Alert>
      {saved ? (
        <Alert variant="success">
          Saved: {saved.maxExtraBags === 0 ? 'extra bags are not offered.' : `up to ${saved.maxExtraBags} extra bags per passenger at ${formatMoney(saved.extraBagPriceCents, saved.currency)} each.`}
        </Alert>
      ) : null}
      <TextField label="Price of one extra bag" inputMode="decimal" hint="In your airline's currency, for example 30 or 30.50." required value={values.price} onChange={(event) => setValues({ ...values, price: event.target.value })} error={errors.price} />
      <TextField label="Most extra bags per passenger" inputMode="numeric" hint="Use 0 if you do not offer extra bags. Each extra bag may weigh at most the cabin's free-bag limit." required value={values.maxExtraBags} onChange={(event) => setValues({ ...values, maxExtraBags: event.target.value })} error={errors.maxExtraBags} />
      <FormActions primaryLabel="Save baggage policy" submitting={submitting} submittingLabel="Saving…" />
    </form>
  );
}
