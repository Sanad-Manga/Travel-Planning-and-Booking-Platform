import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiError, json, mountWithProviders } from '../testing';
import { CloneButton } from './CloneButton';

const router = { push: vi.fn(), replace: vi.fn() };
vi.mock('next/navigation', () => ({ useRouter: () => router }));
const toast = { success: vi.fn(), error: vi.fn() };
vi.mock('@/components/ToastProvider', () => ({ useToast: () => toast }));
let auth: { user: { role: string; mustChangePassword?: boolean } | null; loading: boolean };
vi.mock('@/components/AuthProvider', () => ({ useAuth: () => auth }));

const fetchMock = vi.fn();
beforeEach(() => {
  auth = { user: { role: 'USER' }, loading: false };
  router.push.mockReset();
  toast.success.mockReset();
  toast.error.mockReset();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(json({ id: 'copy1' }, 201));
  vi.stubGlobal('fetch', fetchMock);
});

const button = () => screen.getByRole('button', { name: 'Clone to my itineraries' });

describe('CloneButton (ITN-21)', () => {
  it('sends a guest to log in, to come back to this trip, without calling the backend', async () => {
    auth = { user: null, loading: false };
    mountWithProviders(<CloneButton id="p1" />);
    await userEvent.click(button());
    expect(router.push).toHaveBeenCalledWith('/login?returnTo=%2Fexplore%2Fp1');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('copies the trip for a traveller and opens the private copy', async () => {
    mountWithProviders(<CloneButton id="p1" />);
    await userEvent.click(button());
    await vi.waitFor(() => expect(router.push).toHaveBeenCalledWith('/itineraries/copy1'));
    expect(fetchMock.mock.calls[0][0]).toBe('/api/itineraries/p1/clone');
    expect(fetchMock.mock.calls[0][1].method).toBe('POST');
    expect(toast.success).toHaveBeenCalledWith('Copied to your itineraries. Your copy is private.');
  });

  it('cannot copy twice by clicking again while leaving', async () => {
    mountWithProviders(<CloneButton id="p1" />);
    await userEvent.click(button());
    await vi.waitFor(() => expect(router.push).toHaveBeenCalled());
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('says so when the trip stopped being public, and lets other failures be retried', async () => {
    fetchMock.mockResolvedValue(apiError(404, 'Itinerary not found'));
    mountWithProviders(<CloneButton id="p1" />);
    await userEvent.click(button());
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith('This itinerary is no longer public, so it cannot be cloned.'));
    expect(router.push).not.toHaveBeenCalled();
    expect(button()).toBeEnabled();
  });

  it('waits until it knows who is looking', () => {
    auth = { user: null, loading: true };
    mountWithProviders(<CloneButton id="p1" />);
    expect(button()).toBeDisabled();
  });

  it.each(['ADMIN', 'AIRLINE_MOD', 'HOTEL_MOD'])('is not offered to a %s, who has no itineraries', (role) => {
    auth = { user: { role }, loading: false };
    mountWithProviders(<CloneButton id="p1" />);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });
});
