import { priceToCents } from '@/features/airline/cabinForm';
import { ApiError } from '@/lib/api';
import { toFriendlyError, type FriendlyError } from '@/lib/apiError';
import type { BudgetCategory, SummaryCategory, TransportMode } from './api';

/** The backend's cap on one entry, in cents (1 billion units of the currency). */
export const AMOUNT_MAX_CENTS = 100_000_000_000;

export const CATEGORY_LABELS: Record<BudgetCategory, string> = {
  FOOD: 'Food',
  ACCOMMODATION: 'Accommodation',
  IN_CITY_TRANSPORT: 'In-city transport',
  ACTIVITIES: 'Activities',
};

/** The summary has one line more than an entry can have: the intercity transport costs. */
export const SUMMARY_LABELS: Record<SummaryCategory, string> = {
  ...CATEGORY_LABELS,
  INTERCITY_TRANSPORT: 'Intercity transport',
};

export const MODE_LABELS: Record<TransportMode, string> = {
  FLIGHT: 'Flight',
  TRAIN: 'Train',
  BUS: 'Bus',
  CAR: 'Car',
  FERRY: 'Ferry',
  OTHER: 'Other',
};

/** Typed whole units ("25.50") to the integer cents the API wants. Never goes through a float. */
export function parseAmount(text: string): { cents: number; error?: undefined } | { cents?: undefined; error: string } {
  const cents = priceToCents(text);
  if (cents === null) return { error: 'Enter an amount of 0 or more, like 25 or 25.50, without commas.' };
  if (cents > AMOUNT_MAX_CENTS) return { error: 'Enter an amount of at most 1000000000.' };
  return { cents };
}

/**
 * A failed save, split into what goes under a field (`fields` are the ones the form has) and what goes in a
 * message above the buttons. Nothing the backend said is dropped.
 */
export function splitSaveError(error: unknown, fields: readonly string[]): { fieldErrors: Record<string, string>; banner: FriendlyError | null } {
  const details = error instanceof ApiError ? error.details : [];
  const fieldErrors: Record<string, string> = {};
  const others: string[] = [];
  for (const { field, message } of details) {
    if (fields.includes(field)) fieldErrors[field] ??= message;
    else others.push(message);
  }
  if (details.length === 0) return { fieldErrors, banner: toFriendlyError(error) };
  return { fieldErrors, banner: others.length > 0 ? { message: others.join(' '), hint: '', fieldErrors: {}, retryable: false } : null };
}
