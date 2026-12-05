import { describe, expect, it } from 'vitest';
import { parseHotelTab, stayOf, validateParty } from './groupStay';

const group = { cityId: 'cairo', fromDayNumber: 1, toDayNumber: 2, dayCount: 2, startDate: '2026-12-30', endDate: '2026-12-31', subtotalCents: 0 };

describe('the stay of a city group (ITN-25)', () => {
  it('checks in on the first day and out the day after the last, across a year end', () => {
    expect(stayOf(group)).toEqual({ checkIn: '2026-12-30', checkOut: '2027-01-01', nights: 2 });
  });

  it('applies the backend limits to guests and rooms', () => {
    expect(validateParty({ guests: '2', rooms: '1' })).toEqual({});
    expect(validateParty({ guests: '100', rooms: '10' })).toEqual({});
    expect(validateParty({ guests: '0', rooms: '11' })).toEqual({
      guests: 'Enter a whole number from 1 to 100.',
      rooms: 'Enter a whole number from 1 to 10.',
    });
    expect(Object.keys(validateParty({ guests: '', rooms: '1.5' }))).toEqual(['guests', 'rooms']);
  });

  it('reads a complete search from the address and ignores anything else', () => {
    const read = (query: string) => parseHotelTab(new URLSearchParams(query));
    expect(read('group=3&guests=2&rooms=1')).toEqual({ group: 3, guests: '2', rooms: '1', search: { fromDayNumber: 3, guests: 2, rooms: 1 } });
    expect(read('')).toEqual({ group: null, guests: '2', rooms: '1', search: null });
    expect(read('group=3&guests=500&rooms=1').search).toBeNull();
    expect(read('group=abc&guests=2&rooms=1')).toMatchObject({ group: null, search: null });
  });
});
