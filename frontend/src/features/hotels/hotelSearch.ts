import { z } from 'zod';
import type { HotelSearchFilters } from '@/api/hotels';

/**
 * HTL-11 / HTL-12: the rules shared by the hotel search form, the URL and the API.
 *
 * One direction: the form stores what a person typed (`"120.50"` in major units, dates as
 * `YYYY-MM-DD`). The URL and the backend use integer cents, so the conversion happens here once.
 */

export type HotelDestinationMode = 'city' | 'country';
export type SortChoice = 'price-asc' | 'price-desc' | 'rating-asc' | 'rating-desc';

/** The part of the form that finds hotels: where and when. */
export interface HotelSearchBaseValues {
  mode: HotelDestinationMode;
  cityId: string;
  countryCode: string;
  checkIn: string;
  checkOut: string;
  guests: string;
  rooms: string;
}

export interface HotelSearchFormValues extends HotelSearchBaseValues {
  /** Major units, exactly as typed, for example `"120.50"`. Empty means no bound. */
  minPrice: string;
  maxPrice: string;
  /** Empty means any rating. */
  minRating: string;
  sort: SortChoice;
}

/** The HTL-12 fields the filter bar owns. */
export type HotelFilterValues = Pick<HotelSearchFormValues, 'minPrice' | 'maxPrice' | 'minRating'>;

export const FILTER_FIELDS = ['minPrice', 'maxPrice', 'minRating'] as const;

/** Two adults in one room is the usual starting point; both fields stay editable. */
export const DEFAULT_HOTEL_SEARCH_FORM: HotelSearchFormValues = {
  mode: 'city',
  cityId: '',
  countryCode: '',
  checkIn: '',
  checkOut: '',
  guests: '2',
  rooms: '1',
  minPrice: '',
  maxPrice: '',
  minRating: '',
  sort: 'price-asc',
};

export const SORT_OPTIONS: ReadonlyArray<{ value: SortChoice; label: string }> = [
  { value: 'price-asc', label: 'Price: low to high' },
  { value: 'price-desc', label: 'Price: high to low' },
  { value: 'rating-desc', label: 'Rating: highest first' },
  { value: 'rating-asc', label: 'Rating: lowest first' },
];

/** The values the backend accepts for `minRating`; `''` (any rating) is rendered separately. */
export const RATING_OPTIONS = ['1', '2', '3', '3.5', '4', '4.5', '5'] as const;

/** The backend compares stay dates in UTC, so the form does too. */
export function todayUtc(now = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function isRealCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function addDaysUtc(date: string, days: number): string {
  if (!isRealCalendarDate(date)) return '';
  const [year, month, day] = date.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/** `"120.50"` -> `12050`. Only called for strings the form already validated. */
export function inputToCents(value: string): number {
  return Math.round(Number(value) * 100);
}

/** `12050` -> `"120.50"`, so a shared URL fills the form with the amount the backend uses. */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function sortToQuery(choice: SortChoice): { sort: 'price' | 'rating'; order: 'asc' | 'desc' } {
  switch (choice) {
    case 'price-desc':
      return { sort: 'price', order: 'desc' };
    case 'rating-asc':
      return { sort: 'rating', order: 'asc' };
    case 'rating-desc':
      return { sort: 'rating', order: 'desc' };
    default:
      return { sort: 'price', order: 'asc' };
  }
}

/** Unknown or missing values fall back to the backend default (`price` + `asc`). */
export function queryToSort(sort: string | null, order: string | null): SortChoice {
  if (sort === 'rating') return order === 'asc' ? 'rating-asc' : 'rating-desc';
  return order === 'desc' ? 'price-desc' : 'price-asc';
}

const dateField = z
  .string()
  .trim()
  .min(1, 'Choose a date.')
  .refine(isRealCalendarDate, 'Choose a real date.');

function wholeNumber(min: number, max: number, label: string) {
  return z
    .string()
    .trim()
    .min(1, `Enter ${label.toLowerCase()}.`)
    .refine(
      (value) => /^\d+$/.test(value) && Number(value) >= min && Number(value) <= max,
      `${label} must be a whole number from ${min} to ${max}.`,
    );
}

const priceField = (label: string) =>
  z
    .string()
    .trim()
    .refine((value) => value === '' || /^\d+(\.\d{1,2})?$/.test(value), `${label} must be an amount like 120 or 120.50.`);

const ratingField = z
  .string()
  .trim()
  .refine(
    (value) => value === '' || (/^\d+(\.\d+)?$/.test(value) && Number(value) >= 1 && Number(value) <= 5),
    'The rating must be from 1 to 5.',
  );

const baseShape = {
  mode: z.enum(['city', 'country']),
  cityId: z.string(),
  countryCode: z.string(),
  checkIn: dateField,
  checkOut: dateField,
  guests: wholeNumber(1, 100, 'Guests'),
  rooms: wholeNumber(1, 10, 'Rooms'),
};

const filterShape = {
  minPrice: priceField('The minimum price'),
  maxPrice: priceField('The maximum price'),
  minRating: ratingField,
};

/** A minimum above the maximum is impossible; the backend checks the same thing in cents. */
function refinePriceOrder(values: HotelFilterValues, context: z.RefinementCtx) {
  if (values.minPrice && values.maxPrice && inputToCents(values.minPrice) > inputToCents(values.maxPrice)) {
    context.addIssue({
      code: 'custom',
      path: ['minPrice'],
      message: 'The minimum price must not be greater than the maximum.',
    });
  }
}

/** Keep the first message for each field, the shape the form's `error` props expect. */
export function firstErrorPerField<T extends string>(
  issues: ReadonlyArray<{ path: readonly PropertyKey[]; message: string }>,
  fields: readonly T[],
): Partial<Record<T, string>> {
  const errors: Partial<Record<T, string>> = {};
  for (const issue of issues) {
    const field = issue.path[0];
    if (typeof field === 'string' && (fields as readonly string[]).includes(field) && !errors[field as T]) {
      errors[field as T] = issue.message;
    }
  }
  return errors;
}

/** The rules that need more than one field: a destination, a real stay and guests. */
function refineBase(values: HotelSearchBaseValues, context: z.RefinementCtx, today: string) {
  if (values.mode === 'city') {
    if (!values.cityId.trim()) context.addIssue({ code: 'custom', path: ['cityId'], message: 'Choose a city.' });
  } else if (!values.countryCode.trim()) {
    context.addIssue({ code: 'custom', path: ['countryCode'], message: 'Choose a country.' });
  }

  if (isRealCalendarDate(values.checkIn) && isRealCalendarDate(values.checkOut) && values.checkOut <= values.checkIn) {
    context.addIssue({ code: 'custom', path: ['checkOut'], message: 'Check-out must be after check-in.' });
  }
  if (isRealCalendarDate(values.checkIn) && values.checkIn < today) {
    context.addIssue({ code: 'custom', path: ['checkIn'], message: 'Check-in cannot be in the past.' });
  }
}

/**
 * The client-side mirror of the backend rules for finding hotels. The backend still validates every
 * request; this only stops an obviously wrong search before it is sent. `today` is injectable for tests.
 */
export function createBaseSearchSchema(today = todayUtc()) {
  return z.object(baseShape).superRefine((values, context) => refineBase(values, context, today));
}

/** The full form, including the HTL-12 filters. Used when the URL is read or written. */
export function createHotelSearchSchema(today = todayUtc()) {
  return z
    .object({
      ...baseShape,
      ...filterShape,
      sort: z.enum(['price-asc', 'price-desc', 'rating-asc', 'rating-desc']),
    })
    .superRefine((values, context) => {
      refineBase(values, context, today);
      refinePriceOrder(values, context);
    });
}

/** Just the filters: what "Apply filters" checks without re-validating the destination and dates. */
export function createFilterSchema() {
  return z.object(filterShape).superRefine(refinePriceOrder);
}

/** What the URL and the form need to agree on. `filters` is null until a complete, valid search exists. */
export interface ParsedHotelSearch {
  values: HotelSearchFormValues;
  filters: HotelSearchFilters | null;
  /** True when the URL tried to describe a search, even if it is incomplete or invalid. */
  hadSearch: boolean;
}

const SEARCH_KEYS = [
  'cityId',
  'countryCode',
  'checkIn',
  'checkOut',
  'guests',
  'rooms',
  'minPrice',
  'maxPrice',
  'minRating',
  'sort',
  'order',
] as const;

function optionalCents(value: string | null): string {
  if (value === null) return '';
  const trimmed = value.trim();
  if (!/^\d+$/.test(trimmed)) return '';
  const cents = Number(trimmed);
  return Number.isSafeInteger(cents) ? centsToInput(cents) : '';
}

/**
 * Reads the URL without trusting it. Incomplete or invalid values leave `filters` null, so no request
 * is made; the form still shows what the link carried so the person can fix it.
 */
export function parseHotelSearchParams(input: URLSearchParams, today = todayUtc()): ParsedHotelSearch {
  const cityId = (input.get('cityId') ?? '').trim();
  const countryCode = (input.get('countryCode') ?? '').trim().toUpperCase();
  const mode: HotelDestinationMode = cityId ? 'city' : countryCode ? 'country' : 'city';

  const values: HotelSearchFormValues = {
    mode,
    cityId,
    // A link with both is ambiguous; the backend rejects it. Keep the city and ignore the country.
    countryCode: cityId ? '' : countryCode,
    checkIn: (input.get('checkIn') ?? '').trim(),
    checkOut: (input.get('checkOut') ?? '').trim(),
    guests: (input.get('guests') ?? '').trim() || DEFAULT_HOTEL_SEARCH_FORM.guests,
    rooms: (input.get('rooms') ?? '').trim() || DEFAULT_HOTEL_SEARCH_FORM.rooms,
    minPrice: optionalCents(input.get('minPrice')),
    maxPrice: optionalCents(input.get('maxPrice')),
    minRating: (input.get('minRating') ?? '').trim(),
    sort: queryToSort(input.get('sort'), input.get('order')),
  };

  const result = createHotelSearchSchema(today).safeParse(values);
  return {
    values: result.success ? result.data : values,
    filters: result.success ? formValuesToFilters(result.data) : null,
    hadSearch: SEARCH_KEYS.some((key) => input.has(key)),
  };
}

/** The API query for a validated form. `usePaginated` adds `page` and `limit`. */
export function formValuesToFilters(values: HotelSearchFormValues): HotelSearchFilters {
  const { sort, order } = sortToQuery(values.sort);
  const filters: HotelSearchFilters = {
    ...(values.mode === 'city' ? { cityId: values.cityId } : { countryCode: values.countryCode }),
    checkIn: values.checkIn,
    checkOut: values.checkOut,
    guests: Number(values.guests),
    rooms: Number(values.rooms),
    sort,
    order,
  };
  if (values.minPrice) filters.minPrice = inputToCents(values.minPrice);
  if (values.maxPrice) filters.maxPrice = inputToCents(values.maxPrice);
  if (values.minRating) filters.minRating = Number(values.minRating);
  return filters;
}

/**
 * The shareable URL for a validated form. Prices stay in integer cents, exactly like the API, so a
 * link can be copied between the page and Swagger. Defaults are omitted to keep the URL readable.
 */
export function formValuesToSearchParams(values: HotelSearchFormValues): URLSearchParams {
  const params = new URLSearchParams();
  if (values.mode === 'city') params.set('cityId', values.cityId);
  else params.set('countryCode', values.countryCode);
  params.set('checkIn', values.checkIn);
  params.set('checkOut', values.checkOut);
  params.set('guests', values.guests);
  params.set('rooms', values.rooms);
  if (values.minPrice) params.set('minPrice', String(inputToCents(values.minPrice)));
  if (values.maxPrice) params.set('maxPrice', String(inputToCents(values.maxPrice)));
  if (values.minRating) params.set('minRating', values.minRating);
  if (values.sort !== 'price-asc') {
    const { sort, order } = sortToQuery(values.sort);
    params.set('sort', sort);
    params.set('order', order);
  }
  return params;
}
