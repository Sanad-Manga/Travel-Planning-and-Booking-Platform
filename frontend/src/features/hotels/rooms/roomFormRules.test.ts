import { describe, expect, it } from 'vitest';
import { centsToPrice, dateRangeSchema, formToRoom, priceToCents, roomFormSchema } from './roomFormRules';

const valid = { name: '101', type: 'Double', beds: '2', maxOccupancy: '3', price: '85.50' };
const messages = (schema: { safeParse: (v: unknown) => { success: boolean; error?: { issues: { message: string }[] } } }, values: object) => {
  const result = schema.safeParse(values);
  return result.success ? [] : result.error!.issues.map((issue) => issue.message);
};

describe('room form rules (HTL-03)', () => {
  it('turns a typed price into integer cents without floating-point errors', () => {
    expect(priceToCents('85')).toBe(8500);
    expect(priceToCents('85.5')).toBe(8550);
    expect(priceToCents('0.29')).toBe(29);
    expect(priceToCents('12,30')).toBe(1230);
    expect(priceToCents('1.234')).toBeNull();
    expect(priceToCents('-5')).toBeNull();
    expect(priceToCents('abc')).toBeNull();
    expect(centsToPrice(8550)).toBe('85.50');
    expect(centsToPrice(5)).toBe('0.05');
  });

  it('accepts a valid room and sends whole numbers and cents', () => {
    expect(messages(roomFormSchema, valid)).toEqual([]);
    expect(formToRoom(valid)).toEqual({ name: '101', type: 'Double', beds: 2, maxOccupancy: 3, pricePerNightCents: 8550 });
  });

  it('needs a name and type, at least 1 bed and 1 guest, and a price above 0', () => {
    expect(messages(roomFormSchema, { ...valid, name: ' ', type: '' })).toEqual(['Enter a room number or name.', 'Enter a room type, e.g. Double.']);
    expect(messages(roomFormSchema, { ...valid, beds: '0' })).toEqual(['The number of beds must be at least 1.']);
    expect(messages(roomFormSchema, { ...valid, maxOccupancy: '0' })).toEqual(['The maximum number of guests must be at least 1.']);
    expect(messages(roomFormSchema, { ...valid, maxOccupancy: '1.5' })).toEqual(['Enter the maximum number of guests as a whole number.']);
    expect(messages(roomFormSchema, { ...valid, price: '0' })).toEqual(['The price must be more than 0.']);
    expect(messages(roomFormSchema, { ...valid, price: 'free' })).toEqual(['Enter a price like 85 or 85.50.', 'The price must be more than 0.']);
  });

  it('keeps within the backend limits', () => {
    expect(messages(roomFormSchema, { ...valid, name: 'x'.repeat(51) })).toEqual(['Use at most 50 characters.']);
    expect(messages(roomFormSchema, { ...valid, beds: '21' })).toEqual(['Use at most 20.']);
    expect(messages(roomFormSchema, { ...valid, price: '100000.01' })).toEqual(['Use at most 100000.00.']);
  });

  it('needs real dates with the end after the start', () => {
    expect(messages(dateRangeSchema, { startDate: '2027-03-01', endDate: '2027-03-05' })).toEqual([]);
    expect(messages(dateRangeSchema, { startDate: '', endDate: '' })).toEqual(['Choose a start date.', 'Choose an end date.']);
    expect(messages(dateRangeSchema, { startDate: '2027-03-05', endDate: '2027-03-05' })).toEqual(['The end date must be after the start date.']);
    expect(messages(dateRangeSchema, { startDate: '2027-02-30', endDate: '2027-03-05' })).toEqual(['Choose a start date.']);
  });
});
