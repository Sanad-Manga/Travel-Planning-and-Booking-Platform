import { describe, expect, it } from 'vitest';
import { AMOUNT_MAX_CENTS, parseAmount } from './budget';

describe('parseAmount (ITN-14, ITN-16)', () => {
  it.each([
    ['0', 0],
    ['25', 2500],
    ['25.5', 2550],
    [' 25.05 ', 2505],
    ['0.29', 29],
    ['1000000000', AMOUNT_MAX_CENTS],
  ])('reads "%s" as %i whole cents', (text, cents) => {
    expect(parseAmount(text)).toEqual({ cents });
  });

  it.each(['', '  ', '-1', '1.234', '1,50', '1,000', 'ten', '1e3'])('refuses "%s"', (text) => {
    expect(parseAmount(text)).toEqual({ error: 'Enter an amount of 0 or more, like 25 or 25.50, without commas.' });
  });

  it("refuses more than the backend's cap", () => {
    expect(parseAmount('1000000000.01')).toEqual({ error: 'Enter an amount of at most 1000000000.' });
  });
});
