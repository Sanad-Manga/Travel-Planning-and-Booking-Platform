import { describe, expect, it } from 'vitest';
import { addDaysUtc, hotelStars, isRealCalendarDate, stayDateError } from './hotelDetails';

describe('hotel details date rules', () => {
  it('accepts a future stay and rejects incomplete, impossible and out-of-order dates', () => {
    expect(stayDateError('2027-03-10', '2027-03-13', '2027-03-01')).toBeUndefined();
    expect(stayDateError('2027-03-10', '', '2027-03-01')).toBe('Choose both check-in and check-out dates.');
    expect(stayDateError('2027-02-30', '2027-03-13', '2027-03-01')).toBe('Choose real check-in and check-out dates.');
    expect(stayDateError('2027-03-10', '2027-03-10', '2027-03-01')).toBe('Check-out must be after check-in.');
    expect(stayDateError('2027-02-28', '2027-03-02', '2027-03-01')).toBe('Check-in cannot be in the past.');
  });

  it('handles calendar boundaries and clamps hotel stars to the display range', () => {
    expect(isRealCalendarDate('2028-02-29')).toBe(true);
    expect(isRealCalendarDate('2027-02-29')).toBe(false);
    expect(addDaysUtc('2027-03-31', 1)).toBe('2027-04-01');
    expect(hotelStars(4)).toBe('★★★★☆');
    expect(hotelStars(8)).toBe('★★★★★');
  });
});
