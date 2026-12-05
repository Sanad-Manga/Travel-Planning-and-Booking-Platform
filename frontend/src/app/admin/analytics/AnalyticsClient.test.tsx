import { fireEvent, render, screen, within } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import { formatMoney } from '@/lib/formatMoney';
import { AnalyticsClient, defaultPeriod } from './AnalyticsClient';

vi.mock('next/navigation', () => ({ usePathname: () => '/admin/analytics', useRouter: () => ({ replace: vi.fn() }) }));

const airline = {
  type: 'FLIGHT',
  providerId: 'a1',
  providerName: 'Nile Air',
  bookingCount: 5,
  confirmedBookingCount: 3,
  revenueByCurrency: [
    { currency: 'EGP', revenueCents: 1250000 },
    { currency: 'USD', revenueCents: 45000 },
  ],
};
const hotel = { type: 'HOTEL', providerId: 'h1', providerName: 'Cairo Inn', bookingCount: 2, confirmedBookingCount: 0, revenueByCurrency: [] };
const missing = { ...hotel, providerId: 'h2', providerName: null, bookingCount: 1 };
const report = (providers: unknown[]) => ({
  period: { dateFrom: '2026-12-01', dateTo: '2026-12-04' },
  summary: { totalBookings: 8, flightBookings: 5, hotelBookings: 3, confirmedBookings: 3 },
  providers,
});

// Intl puts a no-break space after the currency code; Testing Library collapses it to a plain space.
const money = (cents: number, currency: string) => formatMoney(cents, currency).replace(/\s+/g, ' ');

const fetchMock = vi.fn();
const urls = () => fetchMock.mock.calls.map(([url]) => url as string);

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => Promise.resolve(Response.json(report([airline, hotel, missing]))));
  vi.stubGlobal('fetch', fetchMock);
});

function mount() {
  return render(
    <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0, shouldRetryOnError: false }}>
      <AnalyticsClient initialPeriod={{ dateFrom: '2026-12-01', dateTo: '2026-12-04' }} />
    </SWRConfig>,
  );
}
const table = () => within(screen.getByRole('table', { name: /Bookings and revenue by provider/ }));

describe('defaultPeriod (BON-01)', () => {
  it('is the first of the current UTC month up to today', () => {
    expect(defaultPeriod(new Date('2026-12-04T22:30:00Z'))).toEqual({ dateFrom: '2026-12-01', dateTo: '2026-12-04' });
  });
});

describe('AnalyticsClient (BON-01)', () => {
  it('shows the period totals and each provider with revenue per currency', async () => {
    mount();
    expect(await screen.findByText('Nile Air')).toBeInTheDocument();
    expect(urls()).toContain('/api/admin/analytics?dateFrom=2026-12-01&dateTo=2026-12-04');

    const totals = within(screen.getByRole('list', { name: 'Period totals' }));
    expect(totals.getByText('Total bookings').parentElement).toHaveTextContent('8');
    expect(totals.getByText('Confirmed or completed').parentElement).toHaveTextContent('3');

    expect(table().getByText(money(1250000, 'EGP'))).toBeInTheDocument();
    expect(table().getByText(money(45000, 'USD'))).toBeInTheDocument();
    expect(table().getByText('Unknown provider')).toBeInTheDocument();
  });

  it('asks again for a new period', async () => {
    mount();
    await screen.findByText('Nile Air');
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-11-01' } });
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-11-30' } });
    await vi.waitFor(() => expect(urls()).toContain('/api/admin/analytics?dateFrom=2026-11-01&dateTo=2026-11-30'));
  });

  it('does not ask when the period is backwards, and says why on the To field', async () => {
    mount();
    await screen.findByText('Nile Air');
    const before = fetchMock.mock.calls.length;
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-12-10' } });
    expect(await screen.findByText('To date must be on or after From date.')).toBeInTheDocument();
    expect(screen.getByLabelText('To')).toHaveAttribute('aria-invalid', 'true');
    expect(fetchMock.mock.calls.length).toBe(before);
  });

  it('the provider filter narrows the table to one provider', async () => {
    mount();
    await screen.findByText('Nile Air');
    fireEvent.change(screen.getByLabelText('Provider'), { target: { value: 'HOTEL:h1' } });
    expect(table().getByText('Cairo Inn')).toBeInTheDocument();
    expect(table().queryByText('Nile Air')).toBeNull();
  });

  it('shows an empty state when there were no bookings in the period', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(Response.json(report([]))));
    mount();
    expect(await screen.findByText('No bookings in this period')).toBeInTheDocument();
  });

  it('shows an error with Try again', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(Response.json({ statusCode: 500, message: 'Boom' }, { status: 500 })));
    mount();
    expect(await screen.findByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
