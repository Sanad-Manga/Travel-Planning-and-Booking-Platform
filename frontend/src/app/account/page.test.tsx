import { render, screen } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import { ConfirmProvider } from '@/components/ConfirmProvider';
import AccountPage from './page';

const replace = vi.fn();
let auth: { user: Record<string, unknown> | null; loading: boolean } = { user: null, loading: false };
vi.mock('next/navigation', () => ({ usePathname: () => '/account', useRouter: () => ({ replace }), useSearchParams: () => new URLSearchParams() }));
vi.mock('@/components/AuthProvider', () => ({ useAuth: () => ({ ...auth, logout: vi.fn(), resetSession: vi.fn(), refresh: vi.fn() }) }));
vi.mock('@/components/ToastProvider', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));

beforeEach(() => {
  replace.mockReset();
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ items: [], page: 1, limit: 50, total: 0, totalPages: 0 })))));
});

function mountSignedIn() {
  return render(
    <ConfirmProvider>
      <SWRConfig value={{ ...swrDefaults, provider: () => new Map() }}>
        <AccountPage />
      </SWRConfig>
    </ConfirmProvider>,
  );
}

describe('/account page (ACC-08, ACC-09, ACC-12)', () => {
  it('shows the profile form and the password form to a signed-in user', () => {
    auth = { user: { id: 'u1', name: 'Ali', email: 'ali@example.com', role: 'USER', preferredCurrency: 'EGP' }, loading: false };
    mountSignedIn();
    expect(screen.getByRole('heading', { level: 1, name: 'Your account' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Profile' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Password' })).toBeInTheDocument();
    expect(screen.getByText('ali@example.com')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Change password' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { level: 2, name: 'Deactivate account' })).toBeInTheDocument();
  });

  it('a moderator sees no Deactivate account section', () => {
    auth = { user: { id: 'm1', name: 'Mona', email: 'mona@example.com', role: 'HOTEL_MODERATOR', preferredCurrency: 'EGP' }, loading: false };
    mountSignedIn();
    expect(screen.getByRole('heading', { level: 2, name: 'Password' })).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Deactivate account' })).toBeNull();
  });

  it('a guest is sent to log in', async () => {
    auth = { user: null, loading: false };
    render(<AccountPage />);
    await vi.waitFor(() => expect(replace).toHaveBeenCalled());
    expect(replace.mock.calls[0][0]).toMatch(/^\/login/);
  });
});
