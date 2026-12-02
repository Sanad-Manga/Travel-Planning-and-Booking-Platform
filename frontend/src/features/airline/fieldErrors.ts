import { ApiError } from '@/lib/api';
import { toFriendlyError, type FriendlyError } from '@/lib/apiError';

/**
 * Splits a failed request into messages that belong on a form field and one for the whole form.
 * `toFriendlyError` only reads field errors on a 400, but a 409 (for example "seats below those booked") also
 * carries `details`, so those are read here as well.
 */
export function splitErrors<K extends string>(error: unknown, fields: readonly K[]): { fields: Partial<Record<K, string>>; form: FriendlyError | null } {
  const friendly = toFriendlyError(error);
  const known: Partial<Record<K, string>> = {};
  for (const field of fields) if (friendly.fieldErrors[field]) known[field] = friendly.fieldErrors[field];
  if (error instanceof ApiError) {
    for (const { field, message } of error.details) if ((fields as readonly string[]).includes(field)) known[field as K] = message;
  }
  return { fields: known, form: Object.keys(known).length === 0 ? friendly : null };
}
