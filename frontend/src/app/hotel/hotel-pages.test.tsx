import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HotelAreaNavigation } from '@/features/hotels/moderator/HotelAreaNavigation';
import { HotelSectionPlaceholder } from '@/features/hotels/moderator/HotelSectionPlaceholder';

const current = vi.hoisted(() => ({ pathname: '/hotel' }));

vi.mock('next/navigation', () => ({ usePathname: () => current.pathname }));

describe('hotel moderator navigation', () => {
  beforeEach(() => {
    current.pathname = '/hotel';
  });

  it('links to every moderator section and marks the active page', () => {
    render(<HotelAreaNavigation />);
    const navigation = screen.getByRole('navigation', { name: 'Hotel management' });
    expect(navigation.querySelectorAll('a')).toHaveLength(7);
    expect(screen.getByRole('link', { name: 'Overview' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Profile' })).toHaveAttribute('href', '/hotel/profile');
    expect(screen.getByRole('link', { name: 'Rooms' })).toHaveAttribute('href', '/hotel/rooms');
    expect(screen.getByRole('link', { name: 'Availability' })).toHaveAttribute('href', '/hotel/status');
    expect(screen.getByRole('link', { name: 'Policies' })).toHaveAttribute('href', '/hotel/policies');
    expect(screen.getByRole('link', { name: 'Reservations' })).toHaveAttribute('href', '/hotel/reservations');
    expect(screen.getByRole('link', { name: 'Reviews' })).toHaveAttribute('href', '/hotel/reviews');
  });

  it('shows a real placeholder for planned sections and rejects unknown sections at the route', () => {
    render(<HotelSectionPlaceholder section="rooms" />);
    expect(screen.getByRole('heading', { name: 'Rooms' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Back to hotel overview' })).toHaveAttribute('href', '/hotel');
    expect(HotelSectionPlaceholder({ section: 'unknown' })).toBeNull();
  });
});
