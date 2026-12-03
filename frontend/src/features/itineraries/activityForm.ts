import { z } from 'zod';
import type { Activity, CreateActivityBody, UpdateActivityBody } from './api';

export const ACTIVITY_NAME_MAX_LENGTH = 100;
export const ACTIVITY_DESCRIPTION_MAX_LENGTH = 2000;
const COST_MAX_CENTS = 100_000_000_000;
const AMOUNT = /^\d+(\.\d{1,2})?$/;

/** "19.99" as 1999. Worked out on the digits, so no floating point rounding gets in. */
function toCents(amount: string): number {
  const [units, fraction = ''] = amount.split('.');
  return Number(units) * 100 + Number(fraction.padEnd(2, '0'));
}

/** Stored cents as the text of the cost box: 3500 is "35", 1999 is "19.99", no cost is empty. */
export function centsToInput(cents: number | null): string {
  if (cents === null) return '';
  const fraction = cents % 100;
  return fraction === 0 ? String(cents / 100) : `${Math.floor(cents / 100)}.${String(fraction).padStart(2, '0')}`;
}

/** ITN-10: the same rules as the backend's activity DTOs, checked before anything is sent. */
export const activityFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name.').max(ACTIVITY_NAME_MAX_LENGTH, `Use at most ${ACTIVITY_NAME_MAX_LENGTH} characters.`),
  description: z.string().trim().max(ACTIVITY_DESCRIPTION_MAX_LENGTH, `Use at most ${ACTIVITY_DESCRIPTION_MAX_LENGTH} characters.`),
  time: z.string().regex(/^$|^([01]\d|2[0-3]):[0-5]\d$/, 'Use a time like 08:30.'),
  cost: z
    .string()
    .trim()
    .refine((value) => value === '' || (AMOUNT.test(value) && toCents(value) <= COST_MAX_CENTS), 'Enter an amount like 12 or 12.50, up to 1,000,000,000.'),
});

export type ActivityFormValues = z.infer<typeof activityFormSchema>;

export const EMPTY_ACTIVITY: ActivityFormValues = { name: '', description: '', time: '', cost: '' };

function parts(values: ActivityFormValues) {
  const cost = values.cost.trim();
  return { name: values.name.trim(), description: values.description.trim(), costCents: cost === '' ? null : toCents(cost) };
}

/** A new activity: the backend rejects `null` here, so an empty time or cost is left out. */
export function toCreateBody(values: ActivityFormValues): CreateActivityBody {
  const { name, description, costCents } = parts(values);
  return { name, description, ...(values.time && { time: values.time }), ...(costCents !== null && { costCents }) };
}

/** An edit: `null` is how the backend clears a time or a cost. */
export function toUpdateBody(values: ActivityFormValues): UpdateActivityBody {
  const { name, description, costCents } = parts(values);
  return { name, description, time: values.time || null, costCents };
}

/** The text under "Delete activity?": its photos go with it. */
export function activityDeletionMessage(activity: Pick<Activity, 'images'>): string {
  const photos = activity.images.length > 0 ? `This also removes its photos (${activity.images.length}). ` : '';
  return `${photos}This cannot be undone.`;
}
