import { describe, expect, it } from 'vitest';
import {
  buildSearchHref,
  centsToPriceInput,
  formatDuration,
  isFlightId,
  isSelectionComplete,
  parseFlightSearchQuery,
  parseSortChoice,
  priceInputToCents,
  readFlightSelection,
  readSearchForm,
  readSearchFilters,
  selectionParams,
  sortChoiceOf,
  toFlightSearchQuery,
  validateSearchForm,
  type SearchFormValues,
} from './searchParams';

const OUTBOUND_ID = '674a1b2c3d4e5f6a7b8c9d0e';
const RETURN_ID = '674a1b2c3d4e5f6a7b8c9d0f';

const form: SearchFormValues = {
  departureAirport: 'cai',
  arrivalAirport: 'jfk',
  departureDate: '2026-12-01',
  returnDate: '',
  passengers: '2',
  cabinClass: 'ECONOMY',
};

describe('flight search URL and form rules (FLT-11, FLT-12, FLT-15)', () => {
  it('reads the form back from a search URL', () => {
    const params = new URLSearchParams('departureAirport=cai&arrivalAirport=JFK&departureDate=2026-12-01&passengers=2&cabinClass=BUSINESS');
    expect(readSearchForm(params)).toEqual({
      departureAirport: 'CAI',
      arrivalAirport: 'JFK',
      departureDate: '2026-12-01',
      returnDate: '',
      passengers: '2',
      cabinClass: 'BUSINESS',
    });
  });

  it('checks the required fields before a search is sent', () => {
    const errors = validateSearchForm({
      departureAirport: '',
      arrivalAirport: '',
      departureDate: '',
      returnDate: '',
      passengers: '',
      cabinClass: '',
    });
    expect(errors).toEqual({
      departureAirport: 'Choose a departure airport.',
      arrivalAirport: 'Choose an arrival airport.',
      departureDate: 'Choose a departure date.',
      passengers: 'Enter how many passengers are travelling.',
    });
  });

  it('rejects the same airport, an impossible date and a return before departure', () => {
    expect(
      validateSearchForm({ ...form, arrivalAirport: 'CAI' }),
    ).toMatchObject({ arrivalAirport: 'Choose an arrival airport different from the departure airport.' });

    expect(validateSearchForm({ ...form, departureDate: '2026-02-30' })).toMatchObject({
      departureDate: 'Choose a real calendar date.',
    });

    expect(validateSearchForm({ ...form, departureDate: '2026-12-08', returnDate: '2026-12-01' })).toMatchObject({
      returnDate: 'The return date must be on or after the departure date.',
    });
  });

  it('accepts whole passengers only, within one booking', () => {
    expect(validateSearchForm({ ...form, passengers: '0' })).toMatchObject({ passengers: 'Passengers must be a whole number of 1 or more.' });
    expect(validateSearchForm({ ...form, passengers: '1.5' })).toMatchObject({ passengers: 'Passengers must be a whole number of 1 or more.' });
    expect(validateSearchForm({ ...form, passengers: '10' })).toMatchObject({ passengers: 'A booking can hold at most 9 passengers.' });
    expect(validateSearchForm({ ...form, passengers: '3' })).toEqual({});
    expect(validateSearchForm({ ...form, passengers: '9' })).toEqual({});
  });

  it('turns a valid form into the query the API and URL share', () => {
    const query = toFlightSearchQuery(form, { sort: 'price', order: 'asc', minPrice: 40000, maxPrice: 90000 });
    expect(query).toEqual({
      departureAirport: 'CAI',
      arrivalAirport: 'JFK',
      departureDate: '2026-12-01',
      passengers: 2,
      cabinClass: 'ECONOMY',
      minPrice: 40000,
      maxPrice: 90000,
      sort: 'price',
      order: 'asc',
      page: 1,
      limit: 10,
    });
    expect(buildSearchHref(query)).toBe(
      '/flights?departureAirport=CAI&arrivalAirport=JFK&departureDate=2026-12-01&passengers=2&sort=price&order=asc&page=1&limit=10&cabinClass=ECONOMY&minPrice=40000&maxPrice=90000',
    );
  });

  it('parses a round-trip URL and ignores an incomplete one', () => {
    const params = new URLSearchParams(
      'departureAirport=CAI&arrivalAirport=JFK&departureDate=2026-12-01&returnDate=2026-12-08&passengers=1&sort=duration&order=desc&page=2',
    );
    expect(parseFlightSearchQuery(params)).toMatchObject({
      returnDate: '2026-12-08',
      sort: 'duration',
      order: 'desc',
      page: 2,
      limit: 10,
    });
    expect(parseFlightSearchQuery(new URLSearchParams('departureAirport=CAI'))).toBeNull();
    expect(
      parseFlightSearchQuery(
        new URLSearchParams('departureAirport=CAI&arrivalAirport=JFK&departureDate=2026-02-30&passengers=1'),
      ),
    ).toBeNull();
  });

  it('reads filters with safe defaults', () => {
    expect(readSearchFilters(new URLSearchParams('minPrice=40000&maxPrice=90000&sort=price&page=3'))).toEqual({
      minPrice: 40000,
      maxPrice: 90000,
      sort: 'price',
      order: 'asc',
      page: 3,
    });
    expect(readSearchFilters(new URLSearchParams('minPrice=-1&sort=unknown&order=sideways&page=0'))).toEqual({
      minPrice: undefined,
      maxPrice: undefined,
      sort: 'departureTime',
      order: 'asc',
      page: 1,
    });
  });

  it('converts typed prices to cents and back without floats', () => {
    expect(priceInputToCents('400')).toBe(40000);
    expect(priceInputToCents('400.5')).toBe(40050);
    expect(priceInputToCents('')).toBeUndefined();
    expect(priceInputToCents('-1')).toBeNull();
    expect(priceInputToCents('free')).toBeNull();
    expect(centsToPriceInput(40000)).toBe('400');
    expect(centsToPriceInput(40050)).toBe('400.50');
    expect(centsToPriceInput(undefined)).toBe('');
  });

  it('maps a sort choice and shows a duration across time zones', () => {
    expect(sortChoiceOf('price', 'desc')).toBe('price:desc');
    expect(parseSortChoice('duration:asc')).toEqual({ sort: 'duration', order: 'asc' });
    expect(parseSortChoice('nonsense')).toEqual({ sort: 'departureTime', order: 'asc' });
    expect(formatDuration('2026-12-01T12:30:00.000Z', '2026-12-01T20:45:00.000Z')).toBe('8h 15m');
    expect(formatDuration('2026-12-01T12:30:00.000Z', '2026-12-01T12:45:00.000Z')).toBe('15m');
    expect(formatDuration('not-a-date', '2026-12-01T12:45:00.000Z')).toBe('\u2014');
  });

  it('keeps both chosen legs in the search URL', () => {
    const query = toFlightSearchQuery({ ...form, returnDate: '2026-12-08' });
    const selection = {
      outboundId: OUTBOUND_ID,
      outboundCabin: 'ECONOMY' as const,
      returnId: RETURN_ID,
      returnCabin: 'BUSINESS' as const,
    };
    const href = buildSearchHref(query, selection);
    const params = new URL(href, 'http://local').searchParams;

    expect(params.get('departureAirport')).toBe('CAI');
    expect(params.get('returnDate')).toBe('2026-12-08');
    expect(params.get('outboundId')).toBe(OUTBOUND_ID);
    expect(params.get('outboundCabin')).toBe('ECONOMY');
    expect(params.get('returnId')).toBe(RETURN_ID);
    expect(params.get('returnCabin')).toBe('BUSINESS');
    expect(readFlightSelection(params)).toEqual(selection);
    expect(isSelectionComplete(selection, true)).toBe(true);
  });

  it('drops a half-chosen leg instead of sending it to the API', () => {
    expect(selectionParams({ outboundCabin: 'ECONOMY' })).toEqual({});
    expect(selectionParams({ outboundId: OUTBOUND_ID })).toEqual({});
    expect(selectionParams({ outboundId: OUTBOUND_ID, outboundCabin: 'ECONOMY', returnId: RETURN_ID })).toEqual({
      outboundId: OUTBOUND_ID,
      outboundCabin: 'ECONOMY',
    });

    expect(readFlightSelection(new URLSearchParams(`outboundId=${OUTBOUND_ID}&outboundCabin=ECONOMY`))).toEqual({
      outboundId: OUTBOUND_ID,
      outboundCabin: 'ECONOMY',
    });
    expect(readFlightSelection(new URLSearchParams(`returnId=${RETURN_ID}&returnCabin=ECONOMY`))).toEqual({});
    expect(readFlightSelection(new URLSearchParams(`outboundId=not-an-id&outboundCabin=ECONOMY`))).toEqual({});
    expect(readFlightSelection(new URLSearchParams(`outboundId=${OUTBOUND_ID}&outboundCabin=SOFA`))).toEqual({});
    expect(isFlightId(OUTBOUND_ID)).toBe(true);
    expect(isFlightId('f1')).toBe(false);
  });

  it('needs both legs before a round trip can continue to booking', () => {
    expect(isSelectionComplete({}, false)).toBe(false);
    expect(isSelectionComplete({ outboundId: OUTBOUND_ID, outboundCabin: 'ECONOMY' }, false)).toBe(true);
    expect(isSelectionComplete({ outboundId: OUTBOUND_ID, outboundCabin: 'ECONOMY' }, true)).toBe(false);
    expect(
      isSelectionComplete({ outboundId: OUTBOUND_ID, outboundCabin: 'ECONOMY', returnId: RETURN_ID, returnCabin: 'ECONOMY' }, true),
    ).toBe(true);
  });
});
