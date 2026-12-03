import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { SWRConfig } from 'swr';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { HotelProfile } from '@/api/hotels';
import { swrDefaults } from '@/api/useApi';
import { ConfirmProvider } from '@/components/ConfirmProvider';
import { ToastProvider } from '@/components/ToastProvider';
import { ApiError } from '@/lib/api';
import { HotelProfileForm } from './HotelProfileForm';
import { HotelPhotoManager } from './HotelPhotoManager';
import type { ImageReference } from '@/components/ImageUploader';

const api = vi.hoisted(() => ({ patch: vi.fn(), upload: vi.fn(), remove: vi.fn() }));

vi.mock('@/api/hotels', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/api/hotels')>();
  return { ...actual, updateHotelProfile: api.patch };
});

vi.mock('@/api/uploads', () => ({
  uploadImage: api.upload,
  removeImage: api.remove,
}));

vi.mock('@/components/pickers', () => ({
  CountryPicker: ({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) => (
    <label>
      {label}
      <input value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  ),
  CityPicker: ({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) => (
    <label>
      {label}
      <input value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  ),
}));

const hotel: HotelProfile = {
  id: 'hotel-1',
  name: 'Nile View Hotel',
  address: '12 Corniche El Nil',
  cityId: 'CAI',
  countryCode: 'EG',
  description: 'A hotel on the Nile.',
  photos: [],
  starRating: 4,
  amenities: ['WiFi', 'Pool'],
  policies: { hotelId: 'hotel-1', checkInTime: null, checkOutTime: null, cancellationTiers: [] },
  averageRating: null,
  reviewCount: 0,
  reviews: [],
  rooms: null,
};

function wrap(ui: React.ReactNode) {
  return render(
    <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>
      <ToastProvider>
        <ConfirmProvider>{ui}</ConfirmProvider>
      </ToastProvider>
    </SWRConfig>,
  );
}

function HotelPhotoManagerHarness() {
  const [images, setImages] = useState<ImageReference[]>([]);
  return (
    <HotelPhotoManager
      hotelId="hotel-1"
      images={images}
      onChange={(update) => setImages((current) => update(current))}
    />
  );
}

describe('hotel profile editor (HTL-01)', () => {
  beforeEach(() => {
    api.patch.mockReset().mockResolvedValue({});
    api.upload.mockReset();
    api.remove.mockReset();
  });

  it('validates required fields and sends the profile fields without countryCode', async () => {
    const onSaved = vi.fn().mockResolvedValue(undefined);
    wrap(<HotelProfileForm hotel={hotel} onSaved={onSaved} />);

    fireEvent.change(screen.getByLabelText(/Hotel name/), { target: { value: '  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText('Enter a hotel name.')).toBeInTheDocument();
    expect(api.patch).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText(/Hotel name/), { target: { value: 'Nile View Hotel' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));
    await waitFor(() => expect(api.patch).toHaveBeenCalledWith('hotel-1', {
      name: 'Nile View Hotel',
      address: '12 Corniche El Nil',
      cityId: 'CAI',
      description: 'A hotel on the Nile.',
      starRating: 4,
      amenities: ['WiFi', 'Pool'],
    }));
    expect(onSaved).toHaveBeenCalledOnce();
    expect(await screen.findByText('Hotel profile saved.')).toBeInTheDocument();
  });

  it('maps backend field errors to the matching form field', async () => {
    api.patch.mockRejectedValue(
      new ApiError(409, 'Validation failed', [{ field: 'name', message: 'A hotel with this name already exists in this city' }]),
    );
    wrap(<HotelProfileForm hotel={hotel} onSaved={vi.fn()} />);

    fireEvent.click(screen.getByRole('button', { name: 'Save profile' }));

    expect(await screen.findByText('A hotel with this name already exists in this city')).toBeInTheDocument();
  });

  it('connects photos to the shared hotel upload and delete helpers', async () => {
    api.upload.mockResolvedValue({ id: 'photo-1', url: '/uploads/photo-1.jpg' });
    api.remove.mockResolvedValue(undefined);
    const user = userEvent.setup();
    wrap(<HotelPhotoManagerHarness />);

    const file = new File(['image'], 'hotel.jpg', { type: 'image/jpeg' });
    await user.upload(screen.getByLabelText('Hotel photos'), file);

    await waitFor(() => expect(api.upload).toHaveBeenCalledWith({ kind: 'hotel', id: 'hotel-1' }, file));
    expect(await screen.findByRole('img', { name: 'Hotel photos preview 1' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete image 1 from Hotel photos' }));
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete image' }));
    await waitFor(() =>
      expect(api.remove).toHaveBeenCalledWith({ kind: 'hotel', id: 'hotel-1', imageId: 'photo-1' }),
    );
    expect(screen.queryByRole('img', { name: 'Hotel photos preview 1' })).not.toBeInTheDocument();
  });
});
