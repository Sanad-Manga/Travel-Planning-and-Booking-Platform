import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ConfirmProvider } from '@/components/ConfirmProvider';
import { DeactivateAccount } from './DeactivateAccount';

const resetSession = vi.fn();
const toastSuccess = vi.fn();
const replace = vi.fn();
let role = 'USER';
vi.mock('@/components/AuthProvider', () => ({
  useAuth: () => ({ user: { id: 'u1', email: 'ali@example.com', role }, loading: false, resetSession }),
}));
vi.mock('@/components/ToastProvider', () => ({ useToast: () => ({ success: toastSuccess, error: vi.fn() }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));

const fetchMock = vi.fn();
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  role = 'USER';
  resetSession.mockReset();
  toastSuccess.mockReset();
  replace.mockReset();
  fetchMock.mockReset();
  fetchMock.mockResolvedValue(json(200, { message: 'Account deactivated' }));
  vi.stubGlobal('fetch', fetchMock);
});

function mount() {
  return render(
    <ConfirmProvider>
      <DeactivateAccount />
    </ConfirmProvider>,
  );
}
const deleteCalls = () => fetchMock.mock.calls.filter(([url, init]) => url === '/api/users/me' && init?.method === 'DELETE');

describe('DeactivateAccount (ACC-12)', () => {
  it('asks first; Cancel sends nothing', async () => {
    mount();
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate account' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Deactivate your account?');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(deleteCalls()).toHaveLength(0);
  });

  it('after confirming, deactivates, goes home and signs the user out once /account is left', async () => {
    const { unmount } = mount();
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate account' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Deactivate account' }));

    await vi.waitFor(() => expect(replace).toHaveBeenCalledWith('/'));
    const [[, init]] = deleteCalls();
    expect(JSON.parse(init.body)).toEqual({ confirm: true });
    expect(toastSuccess).toHaveBeenCalledWith('Your account has been deactivated.');
    // Clearing the user while still on /account would make RequireAuth send them to login instead of home.
    expect(resetSession).not.toHaveBeenCalled();
    unmount();
    expect(resetSession).toHaveBeenCalledTimes(1);
  });

  it('leaving the page without deactivating keeps the session', () => {
    const { unmount } = mount();
    unmount();
    expect(resetSession).not.toHaveBeenCalled();
  });

  it('explains in plain words when upcoming bookings block it, and keeps the user signed in', async () => {
    fetchMock.mockResolvedValue(
      json(409, { statusCode: 409, message: 'You have upcoming confirmed bookings. Cancel them or wait until they are over, then deactivate your account.' }),
    );
    mount();
    await userEvent.click(screen.getByRole('button', { name: 'Deactivate account' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Deactivate account' }));

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('You have upcoming confirmed bookings.');
    expect(alert).toHaveTextContent('Your account is still active.');
    expect(resetSession).not.toHaveBeenCalled();
    expect(replace).not.toHaveBeenCalled();
  });

  it.each(['ADMIN', 'AIRLINE_MODERATOR', 'HOTEL_MODERATOR'])('is not shown to %s (only travellers can deactivate)', (r) => {
    role = r;
    mount();
    expect(screen.queryByRole('button', { name: 'Deactivate account' })).toBeNull();
  });
});
