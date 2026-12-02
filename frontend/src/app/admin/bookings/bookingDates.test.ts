import { expect, it } from 'vitest';
import { bookingDateErrors, isBookingDate } from './bookingDates';

it.each(['2026-02-30', '2026-02-29', '2026-13-01', '2026-00-10', '2026-12-00', '2026-1-01', '12/01/2026', '0099-01-01', 'invalid'])('rejects invalid calendar date %s before a request', (value) => {
  expect(isBookingDate(value)).toBe(false);
  expect(bookingDateErrors({ dateFrom: value }).dateFrom).toBeTruthy();
  expect(bookingDateErrors({ dateTo: value }).dateTo).toBeTruthy();
});
it.each(['2028-02-29', '2026-12-01', '0100-01-01', '9999-12-31'])('accepts backend-supported calendar date %s', (value) => {
  expect(isBookingDate(value)).toBe(true);
});
it('allows either boundary, empty filters and an inclusive single-day range', () => {
  for (const filters of [{}, { dateFrom: '2026-12-01' }, { dateTo: '2026-12-01' }, { dateFrom: '2026-12-01', dateTo: '2026-12-01' }]) {
    expect(bookingDateErrors(filters)).toEqual({});
  }
});
it('rejects reversed ranges on the To field', () => {
  expect(bookingDateErrors({ dateFrom: '2026-12-02', dateTo: '2026-12-01' })).toEqual({ dateTo: 'To date must be on or after From date.' });
});
