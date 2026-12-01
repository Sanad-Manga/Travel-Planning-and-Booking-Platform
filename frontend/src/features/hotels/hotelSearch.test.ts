import { describe, expect, it } from 'vitest';
import {
  addDaysUtc,
  centsToInput,
  createHotelSearchSchema,
  formValuesToFilters,
  formValuesToSearchParams,
  inputToCents,
  isRealCalendarDate,
  parseHotelSearchParams,
  queryToSort,
  sortToQuery,
  todayUtc,
  type HotelSearchFormValues,
} from './hotelSearch';

const TODAY = '2026-11-28';

const valid: HotelSearchFormValues = {
  mode: 'city',
  cityId: 'cairo',
  countryCode: '',
  checkIn: '2026-12-01',
  checkOut: '2026-12-04',
  guests: '2',
  rooms: '1',
  minPrice: '',
  maxPrice: '',
  minRating: '',
  sort: 'price-asc',
};

const check = (values: Partial<HotelSearchFormValues>, today = TODAY) =>
  createHotelSearchSchema(today).safeParse({ ...valid, ...values });

const params = (entries: Record<string, string>) => new URLSearchParams(entries);

describe('hotel search dates (HTL-11)', () => {
  it('uses UTC for today, like the backend', () => {
    expect(todayUtc(new Date('2026-11-28T23:30:00-05:00'))).toBe('2026-11-29');
  });

  it('accepts real calendar dates, including a leap day', () => {
    expect(isRealCalendarDate('2028-02-29')).toBe(true);
    expect(isRealCalendarDate('2026-02-29')).toBe(false);
    expect(isRealCalendarDate('2026-04-31')).toBe(false);
    expect(isRealCalendarDate('2026-4-1')).toBe(false);
  });

  it('adds days across month and year boundaries', () => {
    expect(addDaysUtc('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDaysUtc('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDaysUtc('not a date', 1)).toBe('');
  });
});

describe('hotel search money (HTL-12)', () => {
  it('converts typed major units to integer cents and back', () => {
    expect(inputToCents('120.5')).toBe(12050);
    expect(inputToCents('0.01')).toBe(1);
    expect(centsToInput(12050)).toBe('120.50');
  });
});

describe('hotel search sort (HTL-12)', () => {
  it('maps each choice to the backend sort and order', () => {
    expect(sortToQuery('price-asc')).toEqual({ sort: 'price', order: 'asc' });
    expect(sortToQuery('price-desc')).toEqual({ sort: 'price', order: 'desc' });
    expect(sortToQuery('rating-asc')).toEqual({ sort: 'rating', order: 'asc' });
    expect(sortToQuery('rating-desc')).toEqual({ sort: 'rating', order: 'desc' });
  });

  it('falls back to the default for missing or unknown values', () => {
    expect(queryToSort(null, null)).toBe('price-asc');
    expect(queryToSort('price', 'desc')).toBe('price-desc');
    expect(queryToSort('rating', 'asc')).toBe('rating-asc');
    expect(queryToSort('rating', null)).toBe('rating-desc');
    expect(queryToSort('nonsense', 'sideways')).toBe('price-asc');
  });
});

describe('hotel search form validation (HTL-11)', () => {
  it('accepts a complete city search and a country search', () => {
    expect(check({}).success).toBe(true);
    expect(check({ mode: 'country', cityId: '', countryCode: 'EG' }).success).toBe(true);
  });

  it('asks for the chosen destination only', () => {
    const city = check({ cityId: '' });
    expect(city.success).toBe(false);
    expect(city.error?.issues[0]).toMatchObject({ path: ['cityId'], message: 'Choose a city.' });

    const country = check({ mode: 'country', cityId: '', countryCode: '' });
    expect(country.success).toBe(false);
    expect(country.error?.issues[0]).toMatchObject({ path: ['countryCode'], message: 'Choose a country.' });
  });

  it('rejects an impossible date, a past check-in and a stay that ends too soon', () => {
    expect(check({ checkIn: '2026-02-30' }).error?.issues[0].message).toBe('Choose a real date.');
    expect(check({ checkIn: '2026-11-27', checkOut: '2026-12-01' }).error?.issues[0]).toMatchObject({
      path: ['checkIn'],
      message: 'Check-in cannot be in the past.',
    });
    expect(check({ checkOut: '2026-12-01' }).error?.issues[0]).toMatchObject({
      path: ['checkOut'],
      message: 'Check-out must be after check-in.',
    });
  });

  it('keeps guests and rooms inside the backend limits', () => {
    expect(check({ guests: '1', rooms: '10' }).success).toBe(true);
    expect(check({ guests: '0' }).success).toBe(false);
    expect(check({ guests: '101' }).success).toBe(false);
    expect(check({ guests: '2.5' }).success).toBe(false);
    expect(check({ rooms: '0' }).success).toBe(false);
    expect(check({ rooms: '11' }).success).toBe(false);
  });

  it('accepts an empty price bound and rejects malformed amounts', () => {
    expect(check({ minPrice: '', maxPrice: '' }).success).toBe(true);
    expect(check({ minPrice: '120', maxPrice: '120.50' }).success).toBe(true);
    expect(check({ minPrice: '120.505' }).success).toBe(false);
    expect(check({ minPrice: '1,200' }).success).toBe(false);
    expect(check({ maxPrice: '-10' }).success).toBe(false);
  });

  it('rejects a minimum price above the maximum', () => {
    const result = check({ minPrice: '200', maxPrice: '199.99' });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]).toMatchObject({
      path: ['minPrice'],
      message: 'The minimum price must not be greater than the maximum.',
    });
  });

  it('accepts a decimal rating from 1 to 5 and nothing outside it', () => {
    expect(check({ minRating: '' }).success).toBe(true);
    expect(check({ minRating: '4.5' }).success).toBe(true);
    expect(check({ minRating: '0.9' }).success).toBe(false);
    expect(check({ minRating: '5.1' }).success).toBe(false);
    expect(check({ minRating: 'good' }).success).toBe(false);
  });
});

describe('reading the search URL (HTL-11 / HTL-12)', () => {
  it('reads a complete search and converts cents back to major units', () => {
    const parsed = parseHotelSearchParams(
      params({
        countryCode: 'eg',
        checkIn: '2026-12-01',
        checkOut: '2026-12-03',
        guests: '3',
        rooms: '2',
        minPrice: '5000',
        maxPrice: '20000',
        minRating: '4.5',
        sort: 'rating',
        order: 'desc',
      }),
      TODAY,
    );

    expect(parsed.hadSearch).toBe(true);
    expect(parsed.values).toMatchObject({
      mode: 'country',
      countryCode: 'EG',
      minPrice: '50.00',
      maxPrice: '200.00',
      minRating: '4.5',
      sort: 'rating-desc',
    });
    expect(parsed.filters).toEqual({
      countryCode: 'EG',
      checkIn: '2026-12-01',
      checkOut: '2026-12-03',
      guests: 3,
      rooms: 2,
      minPrice: 5000,
      maxPrice: 20000,
      minRating: 4.5,
      sort: 'rating',
      order: 'desc',
    });
  });

  it('keeps the city and drops the country when a link has both', () => {
    const parsed = parseHotelSearchParams(
      params({ cityId: 'cairo', countryCode: 'EG', checkIn: '2026-12-01', checkOut: '2026-12-02', guests: '2' }),
      TODAY,
    );
    expect(parsed.values.mode).toBe('city');
    expect(parsed.values.countryCode).toBe('');
    expect(parsed.filters).toMatchObject({ cityId: 'cairo', guests: 2, rooms: 1 });
  });

  it('makes no search from an empty or incomplete link, but keeps what it carried', () => {
    const empty = parseHotelSearchParams(params({}), TODAY);
    expect(empty.hadSearch).toBe(false);
    expect(empty.filters).toBeNull();
    expect(empty.values.guests).toBe('2');
    expect(empty.values.rooms).toBe('1');

    const incomplete = parseHotelSearchParams(params({ cityId: 'cairo', checkIn: '2026-12-01' }), TODAY);
    expect(incomplete.hadSearch).toBe(true);
    expect(incomplete.filters).toBeNull();
    expect(incomplete.values.cityId).toBe('cairo');
  });

  it('refuses a past check-in and ignores malformed prices', () => {
    const past = parseHotelSearchParams(
      params({ cityId: 'cairo', checkIn: '2026-11-01', checkOut: '2026-11-03', guests: '2' }),
      TODAY,
    );
    expect(past.filters).toBeNull();

    const prices = parseHotelSearchParams(
      params({ cityId: 'cairo', checkIn: '2026-12-01', checkOut: '2026-12-03', guests: '2', minPrice: '-5', maxPrice: '12.5' }),
      TODAY,
    );
    expect(prices.values.minPrice).toBe('');
    expect(prices.values.maxPrice).toBe('');
    expect(prices.filters).toMatchObject({ cityId: 'cairo' });
  });
});

describe('writing the search URL (HTL-11 / HTL-12)', () => {
  it('writes prices in integer cents and omits the default sort', () => {
    const written = formValuesToSearchParams({
      ...valid,
      guests: '3',
      rooms: '2',
      minPrice: '50',
      maxPrice: '200.50',
      minRating: '4.5',
    });
    expect(written.get('cityId')).toBe('cairo');
    expect(written.get('guests')).toBe('3');
    expect(written.get('rooms')).toBe('2');
    expect(written.get('minPrice')).toBe('5000');
    expect(written.get('maxPrice')).toBe('20050');
    expect(written.get('minRating')).toBe('4.5');
    expect(written.has('sort')).toBe(false);
    expect(written.has('order')).toBe(false);
  });

  it('writes a non-default sort as the backend sort and order', () => {
    const written = formValuesToSearchParams({ ...valid, sort: 'rating-desc' });
    expect(written.get('sort')).toBe('rating');
    expect(written.get('order')).toBe('desc');
  });

  it('round-trips through the URL without changing the search', () => {
    const values: HotelSearchFormValues = {
      ...valid,
      minPrice: '50.00',
      maxPrice: '200.50',
      minRating: '3.5',
      sort: 'price-desc',
    };
    const parsed = parseHotelSearchParams(formValuesToSearchParams(values), TODAY);
    expect(parsed.values).toEqual(values);
    expect(parsed.filters).toEqual(formValuesToFilters(values));
  });
});
