import { z } from 'zod';

export const KEYWORD_MAX_LENGTH = 100;
const MAX_DAYS = 60;

/** The search boxes, as text. The same names are used in the address and in the API query. */
export interface ExploreValues {
  q: string;
  countryCode: string;
  cityId: string;
  minDays: string;
  maxDays: string;
}

export const EMPTY_EXPLORE: ExploreValues = { q: '', countryCode: '', cityId: '', minDays: '', maxDays: '' };
const KEYS = Object.keys(EMPTY_EXPLORE) as Array<keyof ExploreValues>;

const days = z.string().refine((value) => value === '' || (/^\d+$/.test(value) && Number(value) >= 1 && Number(value) <= MAX_DAYS), `Enter a whole number from 1 to ${MAX_DAYS}.`);

const schema = z.object({ minDays: days, maxDays: days }).superRefine(({ minDays, maxDays }, context) => {
  if (minDays && maxDays && Number(minDays) > Number(maxDays)) {
    context.addIssue({ code: 'custom', path: ['maxDays'], message: 'Must not be below the fewest days.' });
  }
});

export type ExploreErrors = Partial<Record<'minDays' | 'maxDays', string>>;

/** ITN-21: the same rules as the backend's search query. Only the day boxes can be wrong. */
export function validateExplore(values: ExploreValues): ExploreErrors {
  const result = schema.safeParse(values);
  if (result.success) return {};
  const errors: ExploreErrors = {};
  for (const issue of result.error.issues) errors[issue.path[0] as keyof ExploreErrors] ??= issue.message;
  return errors;
}

/** The filters in an address. Anyone can type one, so a value the backend would refuse is dropped. */
export function parseExploreParams(params: Pick<URLSearchParams, 'get'>): ExploreValues {
  const values = { ...EMPTY_EXPLORE };
  for (const key of KEYS) values[key] = params.get(key)?.trim() ?? '';
  if (values.q.length > KEYWORD_MAX_LENGTH) values.q = '';
  values.countryCode = values.countryCode.toUpperCase();
  if (!/^[A-Z]{2}$/.test(values.countryCode)) values.countryCode = '';
  if (values.cityId.length > 100) values.cityId = '';
  const errors = validateExplore(values);
  if (errors.minDays) values.minDays = '';
  if (errors.maxDays) {
    // "from 9 to 3 days" has two valid numbers that cannot both apply: drop both.
    values.maxDays = '';
    if (!errors.minDays && /Must not be below/.test(errors.maxDays)) values.minDays = '';
  }
  return values;
}

/** The query string for the address: filled filters only. */
export function exploreQuery(values: ExploreValues): string {
  const params = new URLSearchParams();
  for (const key of KEYS) {
    const value = values[key].trim();
    if (value) params.set(key, value);
  }
  return params.toString();
}
