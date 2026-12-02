'use client';

import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Alert } from '@/components/Alert';
import { CityPicker } from '@/components/pickers';
import { ApiError } from '@/lib/api';
import { toFriendlyError, type FriendlyError } from '@/lib/apiError';
import type { DayBody } from '../api';

export const NOTES_MAX_LENGTH = 2000;

interface DayFormProps {
  /** Names the form for screen readers and tests: "Add a day", "Edit day 2". */
  label: string;
  initial?: { cityId: string; notes: string };
  submitLabel: string;
  onSave: (body: Required<DayBody>) => Promise<void>;
  /** Shows a Cancel button. */
  onCancel?: () => void;
  /** Told about every keystroke and city pick, so the parent can keep an unsaved draft. */
  onDraftChange?: (draft: { cityId: string; notes: string }) => void;
  /** Put the keyboard in the notes box when the form appears (an editor the user just opened). */
  focusNotes?: boolean;
}

const EMPTY = { cityId: '', notes: '' };

/** ITN-05: a day's city (from the shared city list) and notes. Used to add a day and to edit one. */
export function DayForm({ label, initial = EMPTY, submitLabel, onSave, onCancel, onDraftChange, focusNotes }: DayFormProps) {
  const notesRef = useRef<HTMLTextAreaElement>(null);
  const notesId = useId();
  const notesErrorId = useId();
  const [cityId, setCityId] = useState(initial.cityId);
  const [notes, setNotes] = useState(initial.notes);
  const [errors, setErrors] = useState<{ cityId?: string; notes?: string }>({});
  const [banner, setBanner] = useState<FriendlyError | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    // The notes box, not the city picker: focusing the picker would open its list.
    if (focusNotes) notesRef.current?.focus();
  }, [focusNotes]);

  function changeCity(next: string) {
    setCityId(next);
    onDraftChange?.({ cityId: next, notes });
  }

  function changeNotes(next: string) {
    setNotes(next);
    onDraftChange?.({ cityId, notes: next });
  }

  async function submit() {
    if (saving) return;
    setBanner(null);
    if (!cityId) {
      setErrors({ cityId: 'Choose a city.' });
      return;
    }
    setErrors({});
    setSaving(true);
    try {
      await onSave({ cityId, notes: notes.trim() });
      // The add form stays on screen, so it starts again empty. The edit form is closed by its parent.
      setCityId(initial.cityId);
      setNotes(initial.notes);
    } catch (error) {
      const details = error instanceof ApiError ? error.details : [];
      const known = Object.fromEntries(details.filter(({ field }) => field === 'cityId' || field === 'notes').map(({ field, message }) => [field, message]));
      if (Object.keys(known).length > 0) setErrors(known);
      else if (details.length > 0) setBanner({ message: details.map((detail) => detail.message).join(' '), hint: '', fieldErrors: {}, retryable: false });
      else setBanner(toFriendlyError(error));
    } finally {
      setSaving(false);
    }
  }

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    void submit();
  }

  return (
    <form aria-label={label} noValidate onSubmit={onSubmit}>
      {banner ? (
        <Alert variant="error" hint={banner.hint} onRetry={banner.retryable ? () => void submit() : undefined}>
          {banner.message}
        </Alert>
      ) : null}
      <CityPicker label="City" required value={cityId} onChange={changeCity} error={errors.cityId} />
      <div className="field">
        <label className="field-label" htmlFor={notesId}>
          Notes
        </label>
        <textarea
          ref={notesRef}
          id={notesId}
          className="field-input"
          rows={3}
          maxLength={NOTES_MAX_LENGTH}
          value={notes}
          onChange={(event) => changeNotes(event.target.value)}
          aria-invalid={errors.notes ? true : undefined}
          aria-describedby={errors.notes ? notesErrorId : undefined}
        />
        {errors.notes ? (
          <p id={notesErrorId} className="field-error">
            {errors.notes}
          </p>
        ) : null}
      </div>
      <div className="row-actions">
        <button type="submit" className={onCancel ? 'btn' : 'btn btn-primary'} disabled={saving} aria-busy={saving || undefined}>
          {saving ? 'Saving…' : submitLabel}
        </button>
        {onCancel ? (
          <button type="button" className="btn" disabled={saving} onClick={onCancel}>
            Cancel
          </button>
        ) : null}
      </div>
    </form>
  );
}
