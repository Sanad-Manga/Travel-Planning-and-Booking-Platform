import { describe, expect, it } from 'vitest';
import { exploreQuery, parseExploreParams, validateExplore, EMPTY_EXPLORE } from './exploreFilters';

const parse = (query: string) => parseExploreParams(new URLSearchParams(query));

describe('explore search rules (ITN-21)', () => {
  it('reads every filter from the address', () => {
    expect(parse('q=nile&countryCode=EG&cityId=cairo&minDays=2&maxDays=10')).toEqual({
      q: 'nile',
      countryCode: 'EG',
      cityId: 'cairo',
      minDays: '2',
      maxDays: '10',
    });
  });

  it('accepts a lower-case country code, as the backend does', () => {
    expect(parse('countryCode=eg').countryCode).toBe('EG');
  });

  it('drops values in a typed address that the backend would refuse', () => {
    expect(parse(`q=${'a'.repeat(101)}&countryCode=egypt&minDays=0&maxDays=61`)).toEqual(EMPTY_EXPLORE);
    expect(parse('minDays=2.5&maxDays=many')).toEqual(EMPTY_EXPLORE);
    expect(parse('minDays=9&maxDays=3')).toEqual(EMPTY_EXPLORE);
  });

  it('explains what is wrong with the day filters', () => {
    expect(validateExplore({ ...EMPTY_EXPLORE, minDays: '0' })).toEqual({ minDays: 'Enter a whole number from 1 to 60.' });
    expect(validateExplore({ ...EMPTY_EXPLORE, maxDays: '61' })).toEqual({ maxDays: 'Enter a whole number from 1 to 60.' });
    expect(validateExplore({ ...EMPTY_EXPLORE, minDays: '5', maxDays: '2' })).toEqual({ maxDays: 'Must not be below the fewest days.' });
    expect(validateExplore({ ...EMPTY_EXPLORE, minDays: '2', maxDays: '2' })).toEqual({});
  });

  it('puts only the filled filters in the address, trimmed', () => {
    expect(exploreQuery({ ...EMPTY_EXPLORE, q: '  nile  ', maxDays: '7' })).toBe('q=nile&maxDays=7');
    expect(exploreQuery(EMPTY_EXPLORE)).toBe('');
  });
});
