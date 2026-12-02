import { describe, expect, it } from 'vitest';
import { validateBaggage } from './baggageForm';

describe('baggage policy form (FLT-08)', () => {
  it('accepts a price and a number of bags, including 0 bags', () => {
    expect(validateBaggage({ price: '30', maxExtraBags: '2' })).toEqual({});
    expect(validateBaggage({ price: '30.50', maxExtraBags: '0' })).toEqual({});
  });
  it('rejects an empty or zero price and a fractional or negative bag count', () => {
    expect(Object.keys(validateBaggage({ price: '', maxExtraBags: '' })).sort()).toEqual(['maxExtraBags', 'price']);
    expect(validateBaggage({ price: '0', maxExtraBags: '1' }).price).toBeDefined();
    expect(validateBaggage({ price: '5', maxExtraBags: '1.5' }).maxExtraBags).toBeDefined();
    expect(validateBaggage({ price: '5', maxExtraBags: '-1' }).maxExtraBags).toBeDefined();
  });
});
