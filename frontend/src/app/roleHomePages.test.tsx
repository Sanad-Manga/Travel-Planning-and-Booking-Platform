import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Role } from '@/lib/roles';
import AdminLayout from './admin/layout';
import { ComingSoon } from '@/components/ComingSoon';
import { HotelModeratorGate } from '@/features/hotels/moderator/HotelModeratorGate';
import BookingsPage from './bookings/page';

let auth: { user: { id: string; role: Role } | null; loading: boolean } = { user: null, loading: false };
vi.mock('next/navigation', () => ({ usePathname: () => '/x', useRouter: () => ({ replace: vi.fn() }) }));
vi.mock('@/components/AuthProvider', () => ({ useAuth: () => auth }));

beforeEach(() => {
  auth = { user: null, loading: false };
});

const pages = [
  ['Hotel', HotelAreaForTest, 'HOTEL_MODERATOR'],
  ['My bookings', BookingsPage, 'USER'],
] as const;

function HotelAreaForTest() {
  return (
    <HotelModeratorGate initiallyAuthorized={false}>
      <ComingSoon title="Hotel" description="Manage your hotel, rooms and reservations." />
    </HotelModeratorGate>
  );
}

describe('role home pages (ACC-04)', () => {
  it.each(['ADMIN', 'USER', null] as const)('enforces the admin home guard for %s', (role) => {
    auth = { user: role ? { id: 'u', role } : null, loading: false };
    render(<AdminLayout><h1>Admin dashboard</h1></AdminLayout>);
    if (role === 'ADMIN') {
      expect(screen.getByRole('heading', { level: 1, name: 'Admin dashboard' })).toBeInTheDocument();
      expect(screen.getByRole('navigation', { name: 'Admin navigation' })).toBeInTheDocument();
    } else {
      expect(screen.queryByRole('heading', { level: 1, name: 'Admin dashboard' })).toBeNull();
      if (role === 'USER') expect(screen.getByRole('alert')).toHaveTextContent('You do not have access to this page');
    }
  });

  it.each(pages)('%s shows its heading to the right role', (name, Page, role) => {
    auth = { user: { id: 'u', role }, loading: false };
    render(<Page />);
    expect(screen.getByRole('heading', { level: 1, name })).toBeInTheDocument();
    // My bookings is a real page now: it links to both kinds of booking instead of saying "coming soon".
    if (name === 'My bookings') {
      expect(screen.getByRole('link', { name: 'View flight bookings' })).toHaveAttribute('href', '/bookings/flights');
      expect(screen.getByRole('link', { name: 'View hotel reservations' })).toHaveAttribute('href', '/bookings/hotels');
    } else {
      expect(screen.getByText(/coming soon/i)).toBeInTheDocument();
    }
  });

  it.each(pages)('%s hides the page from a guest', (name, Page) => {
    render(<Page />);
    expect(screen.queryByRole('heading', { level: 1, name })).toBeNull();
  });

  it.each(pages)('%s tells another role they have no access', (name, Page) => {
    auth = { user: { id: 'u', role: 'ADMIN' }, loading: false };
    render(<Page />);
    expect(screen.queryByRole('heading', { level: 1, name })).toBeNull();
    expect(screen.getByRole('alert')).toHaveTextContent('You do not have access to this page');
  });

  it('keeps a server-authorized hotel page visible while the browser session initializes', () => {
    auth = { user: null, loading: true };
    render(
      <HotelModeratorGate initiallyAuthorized>
        <p>Server-loaded hotel overview</p>
      </HotelModeratorGate>,
    );
    expect(screen.getByText('Server-loaded hotel overview')).toBeInTheDocument();
  });
});
