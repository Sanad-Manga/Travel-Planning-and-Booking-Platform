'use client';

import { useState, type FormEvent } from 'react';
import { Alert } from '@/components/Alert';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { FormActions } from '@/components/FormActions';
import { ImageUploader, type ImageReference } from '@/components/ImageUploader';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { TextField } from '@/components/TextField';
import { useToast } from '@/components/ToastProvider';
import { useAuth } from '@/components/AuthProvider';
import { removeImage, uploadImage } from '@/api/uploads';
import { useApi } from '@/api/useApi';
import { toFriendlyError, type FriendlyError } from '@/lib/apiError';
import { airlineKey, updateAirline, type Airline } from '../api';
import styles from '../airline.module.css';

const CODE = /^[A-Z0-9]{2,3}$/i;

function ProfileForm({ airline, onSaved }: { airline: Airline; onSaved: () => void }) {
  const toast = useToast();
  const [values, setValues] = useState({ name: airline.name, code: airline.code });
  const [errors, setErrors] = useState<{ name?: string; code?: string }>({});
  const [formError, setFormError] = useState<FriendlyError | null>(null);
  const [submitting, setSubmitting] = useState(false);

  async function submit() {
    const problems: { name?: string; code?: string } = {};
    if (!values.name.trim()) problems.name = 'Enter the airline name.';
    if (!CODE.test(values.code.trim())) problems.code = 'Use 2 or 3 letters or digits, like MS.';
    setErrors(problems);
    setFormError(null);
    if (Object.keys(problems).length > 0) return;
    setSubmitting(true);
    try {
      await updateAirline(airline.id, { name: values.name.trim(), code: values.code.trim() });
      toast.success('Airline profile saved.');
      onSaved();
    } catch (error) {
      const friendly = toFriendlyError(error);
      const known = { name: friendly.fieldErrors.name, code: friendly.fieldErrors.code };
      setErrors(known);
      setFormError(known.name || known.code ? null : friendly);
    } finally {
      setSubmitting(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void submit();
  }

  return (
    <form className="auth-form" onSubmit={onSubmit} noValidate aria-label="Airline profile">
      {formError ? (
        <Alert variant="error" hint={formError.hint} onRetry={formError.retryable ? () => void submit() : undefined}>
          {formError.message}
        </Alert>
      ) : null}
      <TextField label="Airline name" required value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} error={errors.name} />
      <TextField label="Airline code" hint="2 or 3 letters or digits. It starts every flight number, like MS777." required value={values.code} onChange={(event) => setValues({ ...values, code: event.target.value })} error={errors.code} />
      <FormActions primaryLabel="Save profile" submitting={submitting} submittingLabel="Saving…" />
    </form>
  );
}

/** FLT-01: edit the airline's name and code, and upload or remove its logo. */
export function AirlineProfile() {
  const { user } = useAuth();
  const airlineId = user?.airlineId ?? null;
  const { data, error, isLoading, mutate } = useApi<Airline>(airlineId ? airlineKey(airlineId) : null);
  const crumbs = [{ label: 'Home', href: '/airline' }, { label: 'Profile' }];

  if (!airlineId) {
    return <Alert variant="warning">Your account is not linked to an airline yet. Ask an admin to link it.</Alert>;
  }
  if (isLoading) return <Skeleton lines={5} />;
  if (error || !data) {
    const friendly = toFriendlyError(error);
    return (
      <Alert variant="error" hint={friendly.hint} onRetry={() => void mutate()}>
        {friendly.message}
      </Alert>
    );
  }

  const logo: ImageReference[] = data.logoUrl ? [{ id: 'logo', url: data.logoUrl }] : [];
  return (
    <>
      <Breadcrumbs items={crumbs} />
      <PageHeader title="Airline profile" description="How passengers see your airline." />
      <div className={styles.card}>
        <ProfileForm key={`${data.name}${data.code}`} airline={data} onSaved={() => void mutate()} />
      </div>
      <div className={styles.card}>
        <h2>Logo</h2>
        <p>One JPG or PNG, up to 5 MB.</p>
        <ImageUploader
          label="Airline logo"
          maxImages={1}
          images={logo}
          onChange={(update) => void mutate((current) => (current ? { ...current, logoUrl: update(current.logoUrl ? [{ id: 'logo', url: current.logoUrl }] : [])[0]?.url } : current), { revalidate: false })}
          upload={(file) => uploadImage({ kind: 'airline', id: airlineId }, file)}
          remove={() => removeImage({ kind: 'airline', id: airlineId })}
        />
      </div>
    </>
  );
}
