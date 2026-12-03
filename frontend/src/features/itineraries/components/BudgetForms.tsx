'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import { Alert } from '@/components/Alert';
import { Card } from '@/components/Card';
import { FormActions } from '@/components/FormActions';
import { CityPicker, CurrencyPicker } from '@/components/pickers';
import { SelectField } from '@/components/SelectField';
import { TextField } from '@/components/TextField';
import { centsToPrice } from '@/features/airline/cabinForm';
import type { FriendlyError } from '@/lib/apiError';
import type { BudgetCategory, BudgetEntry, TransportBody, TransportCost, TransportMode } from '../api';
import { CATEGORY_LABELS, MODE_LABELS, parseAmount, splitSaveError } from '../budget';

export interface DayOption {
  id: string;
  label: string;
}

type Errors = Record<string, string>;

/** A day deleted elsewhere is no longer a choice, so it counts as not chosen. */
const existingDay = (days: DayOption[], dayId: string) => (days.some((day) => day.id === dayId) ? dayId : '');

/** What both entry forms share: the card, the field errors, the message above the buttons and the one-at-a-time save. */
function useEntrySave(fields: readonly string[]) {
  const [errors, setErrors] = useState<Errors>({});
  const [banner, setBanner] = useState<FriendlyError | null>(null);
  const [saving, setSaving] = useState(false);

  /** `invalid` are the problems found in the browser; with none, `save` runs. */
  async function submit(event: FormEvent, invalid: Errors, save: () => Promise<void>) {
    event.preventDefault();
    if (saving) return;
    setBanner(null);
    setErrors(invalid);
    if (Object.keys(invalid).length > 0) return;
    setSaving(true);
    try {
      await save();
    } catch (error) {
      const split = splitSaveError(error, fields);
      setErrors(split.fieldErrors);
      setBanner(split.banner);
    } finally {
      setSaving(false);
    }
  }

  return { errors, banner, saving, submit };
}

interface EntryFormShellProps {
  title: string;
  submitLabel: string;
  banner: FriendlyError | null;
  saving: boolean;
  onSubmit: (event: FormEvent) => void;
  onCancel: () => void;
  children: ReactNode;
}

function EntryFormShell({ title, submitLabel, banner, saving, onSubmit, onCancel, children }: EntryFormShellProps) {
  return (
    <div className="entry-form">
      <Card title={title} headingLevel={3}>
        <form aria-label={title} noValidate onSubmit={onSubmit}>
          {children}
          {banner ? (
            <Alert variant="error" hint={banner.hint}>
              {banner.message}
            </Alert>
          ) : null}
          <FormActions primaryLabel={submitLabel} submitting={saving} submittingLabel="Saving…" onCancel={onCancel} />
        </form>
      </Card>
    </div>
  );
}

function AmountField({ value, onChange, error, autoFocus }: { value: string; onChange: (value: string) => void; error?: string; autoFocus?: boolean }) {
  return (
    <TextField label="Amount" required inputMode="decimal" autoComplete="off" autoFocus={autoFocus} value={value} onChange={(event) => onChange(event.target.value)} error={error} />
  );
}

function DaySelect({ days, value, onChange, error, autoFocus }: { days: DayOption[]; value: string; onChange: (value: string) => void; error?: string; autoFocus?: boolean }) {
  return (
    <SelectField label="Day" required autoFocus={autoFocus} value={value} onChange={(event) => onChange(event.target.value)} error={error}>
      <option value="">Choose a day</option>
      {days.map((day) => (
        <option key={day.id} value={day.id}>
          {day.label}
        </option>
      ))}
    </SelectField>
  );
}

export interface BudgetValues {
  dayId: string;
  category: BudgetCategory;
  amountCents: number;
  currency: string;
}

interface BudgetEntryFormProps {
  /** The entry being edited; without it the form adds one. */
  entry?: BudgetEntry;
  days: DayOption[];
  /** Preselected for a new entry, until the traveller picks another. */
  defaultCurrency: string;
  onSave: (values: BudgetValues) => Promise<void>;
  onCancel: () => void;
}

/** ITN-14: add or edit one daily budget entry. The day is chosen only when adding. */
export function BudgetEntryForm({ entry, days, defaultCurrency, onSave, onCancel }: BudgetEntryFormProps) {
  const [pickedDay, setDayId] = useState(entry?.dayId ?? '');
  const dayId = existingDay(days, pickedDay);
  const [category, setCategory] = useState<string>(entry?.category ?? '');
  const [amount, setAmount] = useState(entry ? centsToPrice(entry.amountCents) : '');
  const [pickedCurrency, setCurrency] = useState<string | null>(entry?.currency ?? null);
  const currency = pickedCurrency ?? defaultCurrency;
  const { errors, banner, saving, submit } = useEntrySave(['dayId', 'category', 'amountCents', 'currency']);

  function onSubmit(event: FormEvent) {
    const parsed = parseAmount(amount);
    const invalid: Errors = {};
    if (!dayId) invalid.dayId = 'Choose a day.';
    if (!category) invalid.category = 'Choose a category.';
    if (parsed.error !== undefined) invalid.amountCents = parsed.error;
    if (!currency) invalid.currency = 'Choose a currency.';
    void submit(event, invalid, () => onSave({ dayId, category: category as BudgetCategory, amountCents: parsed.cents as number, currency }));
  }

  return (
    <EntryFormShell
      title={entry ? 'Edit budget entry' : 'Add a budget entry'}
      submitLabel={entry ? 'Save entry' : 'Add entry'}
      banner={banner}
      saving={saving}
      onSubmit={onSubmit}
      onCancel={onCancel}
    >
      {entry ? null : <DaySelect days={days} value={dayId} onChange={setDayId} error={errors.dayId} autoFocus />}
      <SelectField label="Category" required autoFocus={Boolean(entry)} value={category} onChange={(event) => setCategory(event.target.value)} error={errors.category}>
        <option value="">Choose a category</option>
        {Object.entries(CATEGORY_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <AmountField value={amount} onChange={setAmount} error={errors.amountCents} />
      <CurrencyPicker required value={currency} onChange={setCurrency} error={errors.currency} />
    </EntryFormShell>
  );
}

interface TransportCostFormProps {
  entry?: TransportCost;
  days: DayOption[];
  defaultCurrency: string;
  onSave: (body: TransportBody) => Promise<void>;
  onCancel: () => void;
}

/** ITN-16: add or edit one intercity transport cost. */
export function TransportCostForm({ entry, days, defaultCurrency, onSave, onCancel }: TransportCostFormProps) {
  const [mode, setMode] = useState<string>(entry?.mode ?? '');
  const [pickedDay, setDayId] = useState(entry?.dayId ?? '');
  const dayId = existingDay(days, pickedDay);
  const [fromCityId, setFrom] = useState(entry?.fromCityId ?? '');
  const [toCityId, setTo] = useState(entry?.toCityId ?? '');
  const [amount, setAmount] = useState(entry ? centsToPrice(entry.amountCents) : '');
  const [pickedCurrency, setCurrency] = useState<string | null>(entry?.currency ?? null);
  const currency = pickedCurrency ?? defaultCurrency;
  const { errors, banner, saving, submit } = useEntrySave(['mode', 'dayId', 'fromCityId', 'toCityId', 'amountCents', 'currency']);

  function onSubmit(event: FormEvent) {
    const parsed = parseAmount(amount);
    const invalid: Errors = {};
    if (!mode) invalid.mode = 'Choose a mode.';
    if (!dayId) invalid.dayId = 'Choose a day.';
    if (!fromCityId) invalid.fromCityId = 'Choose the departure city.';
    if (!toCityId) invalid.toCityId = 'Choose the arrival city.';
    if (parsed.error !== undefined) invalid.amountCents = parsed.error;
    if (!currency) invalid.currency = 'Choose a currency.';
    void submit(event, invalid, () => onSave({ mode: mode as TransportMode, dayId, fromCityId, toCityId, amountCents: parsed.cents as number, currency }));
  }

  const title = entry ? 'Edit transport cost' : 'Add a transport cost';
  return (
    <EntryFormShell
      title={title}
      submitLabel={entry ? 'Save transport cost' : 'Add transport cost'}
      banner={banner}
      saving={saving}
      onSubmit={onSubmit}
      onCancel={onCancel}
    >
      <SelectField label="Mode" required autoFocus value={mode} onChange={(event) => setMode(event.target.value)} error={errors.mode}>
        <option value="">Choose a mode</option>
        {Object.entries(MODE_LABELS).map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <DaySelect days={days} value={dayId} onChange={setDayId} error={errors.dayId} />
      <CityPicker label="From city" required value={fromCityId} onChange={setFrom} error={errors.fromCityId} />
      <CityPicker label="To city" required value={toCityId} onChange={setTo} error={errors.toCityId} />
      <AmountField value={amount} onChange={setAmount} error={errors.amountCents} />
      <CurrencyPicker required value={currency} onChange={setCurrency} error={errors.currency} />
    </EntryFormShell>
  );
}
