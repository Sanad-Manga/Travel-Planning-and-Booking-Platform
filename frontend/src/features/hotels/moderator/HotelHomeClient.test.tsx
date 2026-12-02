import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HotelProfile } from '@/api/hotels';
import { HotelHomeClient } from './HotelHomeClient';

const state = vi.hoisted(() => ({
  auth: { user: null, loading: true },
  useApi: vi.fn(),
}));

vi.mock('@/components/AuthProvider', () => ({ useAuth: () => state.auth }));
vi.mock('@/api/useApi', () => ({ useApi: state.useApi }));

const hotel: HotelProfile = {
  id: 'hotel-1',
  name: 'Nile View Hotel',
  address: '12 Corniche El Nil',
  cityId: 'CAI',
  countryCode: 'EG',
  description: 'A hotel on the Nile.',
  photos: [],
  starRating: 4,
  amenities: [],
  policies: { hotelId: 'hotel-1', checkInTime: null, checkOutTime: null, cancellationTiers: [] },
  averageRating: null,
  reviewCount: 0,
  reviews: [],
  rooms: null,
};

describe('HotelHomeClient server data', () => {
  beforeEach(() => {
    state.auth = { user: null, loading: true };
    state.useApi.mockReset().mockReturnValue({ data: hotel, error: undefined, isLoading: false, mutate: vi.fn() });
  });

  it('renders the server-fetched hotel while the browser auth provider is still initializing', () => {
    render(<HotelHomeClient initialHotelId={hotel.id} initialProfile={hotel} />);

    expect(screen.getByRole('heading', { name: 'Nile View Hotel' })).toBeInTheDocument();
    expect(screen.getByText('A hotel on the Nile.')).toBeInTheDocument();
    expect(state.useApi).toHaveBeenCalledWith('/api/hotels/hotel-1', { fallbackData: hotel });
  });
});
