import { fireEvent, render, screen } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import { HotelSearchForm } from './HotelSearchForm';
import { addDaysUtc, DEFAULT_HOTEL_SEARCH_FORM, todayUtc, type HotelSearchFormValues } from './hotelSearch';

const page = (items: unknown[]) =>
  new Response(JSON.stringify({ items, page: 1, limit: 50, total: items.length, totalPages: 1 }), { status: 200 });

const data: Record<string, unknown[]> = {
  '/api/cities': [{ cityId: 'cairo', name: 'Cairo', countryCode: 'EG' }],
  '/api/countries': [{ code: 'EG', name: 'Egypt', currency: 'EGP' }],
};

const today = todayUtc();
const checkIn = addDaysUtc(today, 10);
const checkOut = addDaysUtc(today, 13);

function initial(overrides: Partial<HotelSearchFormValues> = {}): HotelSearchFormValues {
  return { ...DEFAULT_HOTEL_SEARCH_FORM, checkIn, checkOut, ...overrides };
}

function wrap(ui: React.ReactNode) {
  return render(<SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>{ui}</SWRConfig>);
}

async function pickCity(label = 'City') {
  fireEvent.focus(screen.getByRole('combobox', { name: label }));
  fireEvent.mouseDown(await screen.findByRole('option', { name: /Cairo/ }));
}

describe('HotelSearchForm (HTL-11)', () => {
  beforeEach(() => {
    vi.stubGlobal(
      'fetch',
      vi.fn((url: string) => Promise.resolve(page(data[url.split('?')[0]] ?? []))),
    );
  });
  afterEach(() => vi.unstubAllGlobals());

  it('sends the chosen city and dates to the page', async () => {
    const onSearch = vi.fn();
    wrap(<HotelSearchForm initial={initial()} onSearch={onSearch} />);
    await pickCity();
    fireEvent.change(screen.getByLabelText(/Guests/), { target: { value: '3' } });
    fireEvent.click(screen.getByRole('button', { name: 'Search hotels' }));

    expect(onSearch).toHaveBeenCalledWith({
      mode: 'city',
      cityId: 'cairo',
      countryCode: '',
      checkIn,
      checkOut,
      guests: '3',
      rooms: '1',
    });
  });

  it('offers countries instead of cities when Country is chosen', async () => {
    const onSearch = vi.fn();
    wrap(<HotelSearchForm initial={initial()} onSearch={onSearch} />);
    fireEvent.click(screen.getByRole('radio', { name: 'Country' }));

    expect(screen.queryByRole('combobox', { name: 'City' })).toBeNull();
    fireEvent.focus(screen.getByRole('combobox', { name: 'Country' }));
    fireEvent.mouseDown(await screen.findByRole('option', { name: /Egypt/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Search hotels' }));

    expect(onSearch).toHaveBeenCalledWith(expect.objectContaining({ mode: 'country', countryCode: 'EG', cityId: '' }));
  });

  it('says what is missing instead of sending an empty search', async () => {
    const onSearch = vi.fn();
    wrap(<HotelSearchForm initial={initial({ checkIn: '', checkOut: '', guests: '', rooms: '' })} onSearch={onSearch} />);
    fireEvent.click(screen.getByRole('button', { name: 'Search hotels' }));

    expect(onSearch).not.toHaveBeenCalled();
    expect(screen.getByText('Choose a city.')).toBeInTheDocument();
    expect(screen.getAllByText('Choose a date.')).toHaveLength(2);
    expect(screen.getByText('Enter guests.')).toBeInTheDocument();
    expect(screen.getByText('Enter rooms.')).toBeInTheDocument();
  });

  it('moves check-out to the next day when check-in passes it', () => {
    wrap(<HotelSearchForm initial={initial()} onSearch={() => {}} />);
    fireEvent.change(screen.getByLabelText(/Check-in/), { target: { value: checkOut } });
    expect(screen.getByLabelText(/Check-out/)).toHaveValue(addDaysUtc(checkOut, 1));
  });
});
