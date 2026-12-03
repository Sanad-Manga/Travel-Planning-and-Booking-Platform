import { describe, expect, it } from 'vitest';
import { centsToPrice, EMPTY_CABIN, priceToCents, validateCabin } from './cabinForm';

const ok = { cabinClass: 'ECONOMY', totalSeats: '180', price: '450.50', freeBags: '1', maxBagWeightKg: '23' };

describe('cabin form (FLT-04)', () => {
  it('turns a typed price into integer cents and back', () => {
    expect(priceToCents('450')).toBe(45000);
    expect(priceToCents('450.5')).toBe(45050);
    expect(priceToCents('0.07')).toBe(7);
    expect(priceToCents('4,5')).toBeNull();
    expect(priceToCents('-3')).toBeNull();
    expect(centsToPrice(45050)).toBe('450.50');
  });

  it('accepts a complete cabin', () => {
    expect(validateCabin(ok, { classRequired: true })).toEqual({});
  });

  it('asks for every missing value on an empty form', () => {
    const errors = validateCabin(EMPTY_CABIN, { classRequired: true });
    expect(Object.keys(errors).sort()).toEqual(['cabinClass', 'price', 'totalSeats']);
  });

  it('does not need a class when editing and rejects zero seats, zero price and fractions', () => {
    const errors = validateCabin({ ...ok, cabinClass: '', totalSeats: '0', price: '0', freeBags: '1.5' }, { classRequired: false });
    expect(Object.keys(errors).sort()).toEqual(['freeBags', 'price', 'totalSeats']);
  });
});
