import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { HotelFilterBar } from './HotelFilterBar';
import { addDaysUtc, DEFAULT_HOTEL_SEARCH_FORM, todayUtc, type HotelSearchFormValues } from './hotelSearch';

const initial: HotelSearchFormValues = {
  ...DEFAULT_HOTEL_SEARCH_FORM,
  cityId: 'cairo',
  checkIn: addDaysUtc(todayUtc(), 10),
  checkOut: addDaysUtc(todayUtc(), 12),
};

describe('HotelFilterBar (HTL-12)', () => {
  it('applies valid price bounds and a rating', () => {
    const onApply = vi.fn();
    render(<HotelFilterBar initial={initial} onApply={onApply} onSort={() => {}} />);

    fireEvent.change(screen.getByLabelText('Minimum price per night'), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText('Maximum price per night'), { target: { value: '200.50' } });
    fireEvent.change(screen.getByLabelText('Minimum rating'), { target: { value: '4.5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    expect(onApply).toHaveBeenCalledWith({ minPrice: '50', maxPrice: '200.50', minRating: '4.5' });
  });

  it('sends nothing for an amount that is not a price', () => {
    const onApply = vi.fn();
    render(<HotelFilterBar initial={initial} onApply={onApply} onSort={() => {}} />);

    fireEvent.change(screen.getByLabelText('Minimum price per night'), { target: { value: '1,200' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByText('The minimum price must be an amount like 120 or 120.50.')).toBeInTheDocument();
  });

  it('rejects a minimum above the maximum', () => {
    const onApply = vi.fn();
    render(<HotelFilterBar initial={initial} onApply={onApply} onSort={() => {}} />);

    fireEvent.change(screen.getByLabelText('Minimum price per night'), { target: { value: '300' } });
    fireEvent.change(screen.getByLabelText('Maximum price per night'), { target: { value: '200' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));

    expect(onApply).not.toHaveBeenCalled();
    expect(screen.getByText('The minimum price must not be greater than the maximum.')).toBeInTheDocument();
  });

  it('applies a sort choice immediately', () => {
    const onSort = vi.fn();
    render(<HotelFilterBar initial={initial} onApply={() => {}} onSort={onSort} />);

    fireEvent.change(screen.getByLabelText('Sort by'), { target: { value: 'rating-desc' } });
    expect(onSort).toHaveBeenCalledWith('rating-desc');
  });
});
