import { describe, expect, it } from 'vitest';
import { baggageText, isBookable, passengersFrom, seatsText } from './flightDetails';
import { MAX_PASSENGERS } from './searchParams';

describe('flight details helpers (FLT-17)', () => {
  it('reads the seats left in plain words, including sold out', () => {
    expect(seatsText(0)).toBe('Sold out');
    expect(seatsText(1)).toBe('1 seat left');
    expect(seatsText(12)).toBe('12 seats left');
  });

  it('reads a cabin baggage allowance, singular and plural', () => {
    expect(baggageText({ freeBags: 0, maxBagWeightKg: 23 })).toBe('No free checked bags');
    expect(baggageText({ freeBags: 1, maxBagWeightKg: 23 })).toBe('1 free checked bag up to 23 kg');
    expect(baggageText({ freeBags: 2, maxBagWeightKg: 32 })).toBe('2 free checked bags up to 32 kg each');
  });

  it('only offers to book a scheduled flight', () => {
    expect(isBookable('SCHEDULED')).toBe(true);
    expect(isBookable('DEPARTED')).toBe(false);
    expect(isBookable('CANCELLED')).toBe(false);
  });

  it('keeps a valid passenger count and falls back to one for anything else', () => {
    expect(passengersFrom('2')).toBe(2);
    expect(passengersFrom(' 4 ')).toBe(4);
    expect(passengersFrom('500')).toBe(MAX_PASSENGERS);
    expect(passengersFrom(String(MAX_PASSENGERS + 1))).toBe(MAX_PASSENGERS);
    expect(passengersFrom('0')).toBe(1);
    expect(passengersFrom('2.5')).toBe(1);
    expect(passengersFrom('-3')).toBe(1);
    expect(passengersFrom('many')).toBe(1);
    expect(passengersFrom('')).toBe(1);
    expect(passengersFrom(undefined)).toBe(1);
    expect(passengersFrom(['3'])).toBe(1);
  });
});
