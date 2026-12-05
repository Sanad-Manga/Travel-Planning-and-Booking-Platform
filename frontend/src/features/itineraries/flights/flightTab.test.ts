import { describe, expect, it } from 'vitest';
import { flightDefaults, flightTabQuery, parseFlightTab, validateFlightTab } from './flightTab';

const trip = { startDate: '2026-12-20', days: [{ date: '2026-12-20' }, { date: '2026-12-21' }, { date: '2026-12-22' }] };
const valid = { departureAirport: 'LHR', tripType: 'ROUND_TRIP' as const, departureDate: '2026-12-20', returnDate: '2026-12-22', passengers: '1', cabinClass: '' };

describe('the flight search of an itinerary (ITN-26)', () => {
  it('starts as a round trip from the start date to the date of the last day', () => {
    expect(flightDefaults(trip)).toEqual({ ...valid, departureAirport: '' });
  });

  it('accepts a complete search and rejects each wrong field', () => {
    expect(validateFlightTab(valid)).toEqual({});
    expect(validateFlightTab({ ...valid, departureAirport: '', departureDate: '2026-02-30', passengers: '0' })).toEqual({
      departureAirport: 'Choose the airport you fly from.',
      departureDate: 'Choose a real date.',
      passengers: 'Enter a whole number of 1 or more.',
    });
    expect(validateFlightTab({ ...valid, returnDate: '2026-12-19' })).toEqual({ returnDate: 'Must be on or after the outbound date.' });
    expect(validateFlightTab({ ...valid, returnDate: '' })).toEqual({ returnDate: 'Choose a real date.' });
  });

  it('allows at most as many passengers as one booking holds', () => {
    expect(validateFlightTab({ ...valid, passengers: '9' })).toEqual({});
    expect(validateFlightTab({ ...valid, passengers: '10' })).toEqual({ passengers: 'A booking can hold at most 9 passengers.' });
    expect(parseFlightTab(new URLSearchParams('departureAirport=LHR&passengers=20'), trip).search).toBeNull();
  });

  it('ignores the return date on a one-way search and leaves it out of the address', () => {
    const oneWay = { ...valid, tripType: 'ONE_WAY' as const, returnDate: '2000-01-01' };
    expect(validateFlightTab(oneWay)).toEqual({});
    expect(flightTabQuery(oneWay)).toBe('departureAirport=LHR&tripType=ONE_WAY&departureDate=2026-12-20&passengers=1');
  });

  it('reads the search back from the address, with the trip dates where the address has none', () => {
    const read = (query: string) => parseFlightTab(new URLSearchParams(query), trip);
    expect(read(flightTabQuery({ ...valid, cabinClass: 'BUSINESS', passengers: '3' })).search).toEqual({
      departureAirport: 'LHR',
      tripType: 'ROUND_TRIP',
      departureDate: '2026-12-20',
      returnDate: '2026-12-22',
      passengers: 3,
      cabinClass: 'BUSINESS',
    });
    expect(read('').search).toBeNull();
    expect(read('departureAirport=london&passengers=1').search).toBeNull();
    expect(read('departureAirport=LHR&tripType=SIDEWAYS&passengers=1').values.tripType).toBe('ROUND_TRIP');
    expect(read('departureAirport=LHR&cabinClass=SOFA&passengers=1').values.cabinClass).toBe('');
  });
});
