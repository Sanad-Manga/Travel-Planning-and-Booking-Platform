import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AdminBooking } from '@/api/admin';
import { swrDefaults } from '@/api/useApi';
import type { AuthUser } from '@/components/AuthProvider';
import { formatMoney } from '@/lib/formatMoney';
import { setUnauthorizedHandler } from '@/lib/api';
import BookingsPage from './page';
import { BookingsClient } from './BookingsClient';

const router = { replace: vi.fn() };
let auth: { user: Pick<AuthUser, 'id' | 'role' | 'status' | 'mustChangePassword'> | null; loading: boolean };
vi.mock('next/navigation', () => ({ usePathname: () => '/admin/bookings', useRouter: () => router }));
vi.mock('@/components/AuthProvider', () => ({ useAuth: () => auth }));

const row = (id = 'Synthetic flight', overrides: Partial<AdminBooking> = {}): AdminBooking => ({
  id, type: 'FLIGHT', bookingReference: id,
  user: { id: 'customer-id', name: 'Synthetic Customer' },
  provider: { id: 'provider-id', name: 'Synthetic Airline' },
  startDate: '2027-01-01T23:55:00.000Z', endDate: '2027-01-02T02:30:00.000Z',
  totalCents: 250000, currency: 'EGP', status: 'CONFIRMED', createdAt: '2026-12-01T12:00:00.000Z', ...overrides,
});
const page = (items: AdminBooking[], pageNumber = 1, total = items.length) =>
  Response.json({ items, page: pageNumber, limit: 10, total, totalPages: Math.ceil(total / 10) });
const http = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const initial = '/api/admin/bookings?page=1&limit=10';
const urls = () => http.mock.calls.map(([url]) => url);
function mount(direct = false) {
  const cache = new Map();
  const tree = () => <SWRConfig value={{ ...swrDefaults, provider: () => cache, dedupingInterval: 0, shouldRetryOnError: false }}>
    {direct ? <BookingsClient /> : <BookingsPage />}
  </SWRConfig>;
  const view = render(tree());
  return { ...view, refreshAuth: () => view.rerender(tree()) };
}
function change(label: string, value: string) { fireEvent.change(screen.getByLabelText(label), { target: { value } }); }
function click(name: string) { fireEvent.click(screen.getByRole('button', { name })); }
function deferred() {
  let resolve!: (response: Response) => void;
  const promise = new Promise<Response>((done) => { resolve = done; });
  return { promise, resolve };
}
async function loaded() { return screen.findByRole('table', { name: 'Bookings' }); }

beforeEach(() => {
  auth = { user: { id: 'admin', role: 'ADMIN', status: 'ACTIVE' }, loading: false };
  http.mockReset().mockImplementation(async () => page([row()]));
  router.replace.mockClear();
  vi.stubGlobal('fetch', http);
});
afterEach(() => { vi.unstubAllGlobals(); setUnauthorizedHandler(null); });

it.each(['guest', 'USER', 'AIRLINE_MODERATOR', 'HOTEL_MODERATOR', 'forced', 'loading', 'SUSPENDED', 'DEACTIVATED'])('issues no privileged request for %s, even outside the route guard', (kind) => {
  if (kind === 'guest') auth.user = null;
  else if (kind === 'loading') auth.loading = true;
  else if (kind === 'forced') auth.user!.mustChangePassword = true;
  else if (kind === 'SUSPENDED' || kind === 'DEACTIVATED') auth.user!.status = kind;
  else auth.user!.role = kind as AuthUser['role'];
  mount(true);
  expect(http).not.toHaveBeenCalled();
  expect(screen.queryByRole('heading', { name: 'All bookings' })).toBeNull();
});

it('renders the route with the cookie-authenticated GET and all required columns, without mutation controls', async () => {
  mount();
  const table = await loaded();
  expect(http).toHaveBeenCalledExactlyOnceWith(initial, expect.objectContaining({ method: 'GET', credentials: 'include', body: undefined }));
  expect(within(table).getAllByRole('columnheader').map((cell) => cell.textContent)).toEqual(['Reference', 'Type', 'User', 'Provider', 'Dates', 'Amount', 'Status']);
  expect(within(table).getByText('Synthetic Customer')).toBeVisible();
  expect(within(table).getByText('Synthetic Airline')).toBeVisible();
  expect(within(table).getByText('Synthetic flight')).toBeVisible();
  expect(within(table).getByText(/01 Jan 2027, 23:55 UTC/)).toBeVisible();
  expect(within(table).getByText(/02 Jan 2027, 02:30 UTC/)).toBeVisible();
  expect(within(table).getByText(/2,500.00/)).toBeVisible();
  expect(within(table).queryAllByRole('button')).toHaveLength(0);
  expect(within(table).queryAllByRole('link')).toHaveLength(0);
  expect(screen.queryByRole('button', { name: /cancel|refund|edit|export|create/i })).toBeNull();
});

it('keeps hotel calendar dates and missing names, reference and dates readable without exposing IDs', async () => {
  http.mockResolvedValueOnce(page([row('private-id', { type: 'HOTEL', bookingReference: null,
    user: { id: 'private-user-id', name: null }, provider: { id: 'private-provider-id', name: null },
    startDate: '2027-01-02', endDate: null, totalCents: 0, currency: 'USD' })]));
  mount();
  const table = await loaded();
  expect(within(table).getByText('Hotel')).toBeVisible();
  expect(within(table).getByText('02 Jan 2027')).toHaveAttribute('dateTime', '2027-01-02');
  expect(within(table).queryByText(/UTC/)).toBeNull();
  expect(within(table).getAllByText('Unavailable')).toHaveLength(3);
  expect(within(table).getByText('—')).toBeVisible();
  expect(within(table).getByText(/\$0.00/)).toBeVisible();
  expect(table).not.toHaveTextContent(/private-id|private-user-id|private-provider-id|null|undefined|Invalid Date/);
});

it('renders a complete hotel stay as calendar dates and an unavailable flight start gracefully', async () => {
  http.mockResolvedValueOnce(page([row('Stay', { type: 'HOTEL', startDate: '2027-01-01', endDate: '2027-01-04' }), row('No departure', { startDate: null })]));
  mount();
  const table = await loaded();
  expect(within(table).getByText('01 Jan 2027')).toBeVisible();
  expect(within(table).getByText('04 Jan 2027')).toBeVisible();
  expect(within(table).getByText('—')).toBeVisible();
});

it.each([[0, 'EGP'], [12345, 'USD'], [98765432100, 'EUR']] as const)('formats %s integer cents in %s using the shared helper', async (totalCents, currency) => {
  http.mockResolvedValueOnce(page([row('Money', { totalCents, currency })]));
  mount();
  const table = await loaded();
  expect(within(table).getAllByRole('cell')[5]).toHaveTextContent(formatMoney(totalCents, currency).replace(/\s+/g, ' '));
});

const statuses = { PENDING_PAYMENT: 'Awaiting payment', CONFIRMED: 'Confirmed', COMPLETED: 'Completed', EXPIRED: 'Expired', CANCELLED: 'Cancelled' } as const;
it.each(Object.entries(statuses))('uses the shared badge for %s and exact status filter value', async (status, label) => {
  http.mockResolvedValueOnce(page([row(status, { status: status as AdminBooking['status'] })]));
  mount();
  const table = await loaded();
  expect(within(table).getByText(label)).toHaveClass('status-badge');
  change('Booking status', status);
  await waitFor(() => expect(urls().at(-1)).toBe('/api/admin/bookings?status=' + status + '&page=1&limit=10'));
});

it.each(['FLIGHT', 'HOTEL'])('sends exact type %s and omits empty filters', async (type) => {
  mount(); await loaded();
  change('Booking type', type);
  await waitFor(() => expect(urls().at(-1)).toBe('/api/admin/bookings?type=' + type + '&page=1&limit=10'));
});

it.each([['Created from (UTC)', 'dateFrom'], ['Created to (UTC)', 'dateTo']])('supports the independent %s boundary', async (label, parameter) => {
  mount(); await loaded();
  change(label, '2026-12-01');
  await waitFor(() => expect(urls().at(-1)).toBe('/api/admin/bookings?' + parameter + '=2026-12-01&page=1&limit=10'));
});

it('combines all filters in one server request, retains them across pages, resets the page on a change, and clears everything', async () => {
  http.mockImplementation(async (url) => page([row()], Number(new URL(url, 'http://local').searchParams.get('page')), 21));
  mount(); await loaded();
  change('Booking type', 'HOTEL'); await loaded();
  change('Booking status', 'COMPLETED'); await loaded();
  change('Created from (UTC)', '2026-12-01'); await loaded();
  change('Created to (UTC)', '2026-12-31'); await loaded();
  const prefix = '/api/admin/bookings?dateFrom=2026-12-01&dateTo=2026-12-31&status=COMPLETED&type=HOTEL&page=';
  await waitFor(() => expect(urls().at(-1)).toBe(prefix + '1&limit=10'));
  click('Next page'); await screen.findByText('Page 2 of 3');
  expect(urls().at(-1)).toBe(prefix + '2&limit=10');
  click('Previous page'); await screen.findByText('Page 1 of 3');
  await waitFor(() => expect(urls().at(-1)).toBe(prefix + '1&limit=10'));
  click('Next page'); await screen.findByText('Page 2 of 3');
  change('Booking type', 'FLIGHT'); await loaded();
  await waitFor(() => expect(urls()).toContain(prefix.replace('HOTEL', 'FLIGHT') + '1&limit=10'));
  expect(screen.getByLabelText('Booking type')).toHaveValue('FLIGHT');
  expect(screen.getByText('Page 1 of 3')).toBeVisible();
  click('Clear filters'); await loaded();
  await waitFor(() => expect(urls().at(-1)).toBe(initial));
  expect(screen.getByLabelText('Booking status')).toHaveValue('');
  expect(screen.getByLabelText('Created from (UTC)')).toHaveValue('');
  expect(screen.getByLabelText('Created to (UTC)')).toHaveValue('');
  expect(screen.getByRole('button', { name: 'Clear filters' })).toBeDisabled();
});

it('does not send a reversed date range or show stale rows and associates the validation error with its field', async () => {
  mount(); await loaded();
  change('Created from (UTC)', '2026-12-20'); await loaded();
  const count = http.mock.calls.length;
  change('Created to (UTC)', '2026-12-01');
  expect(screen.getByLabelText('Created to (UTC)')).toHaveAccessibleDescription('Inclusive booking creation date. To date must be on or after From date.');
  expect(screen.getByLabelText('Created to (UTC)')).toHaveAttribute('aria-invalid', 'true');
  expect(screen.queryByRole('table')).toBeNull();
  await act(async () => {});
  expect(http).toHaveBeenCalledTimes(count);
  change('Created to (UTC)', '2026-12-20'); await loaded();
  expect(urls().at(-1)).toContain('dateFrom=2026-12-20&dateTo=2026-12-20');
});

it('pauses fetching for an incomplete native date and allows clearing invalid input', async () => {
  mount(); await loaded();
  const input = screen.getByLabelText('Created from (UTC)');
  Object.defineProperty(input, 'validity', { configurable: true, value: { badInput: true } });
  fireEvent.change(input, { target: { value: '2026-12-01' } });
  expect(input).toHaveAttribute('aria-invalid', 'true');
  expect(screen.queryByRole('table')).toBeNull();
  expect(http).toHaveBeenCalledTimes(1);
  click('Clear filters'); await loaded();
  expect(input).toHaveValue('');
});

it('shows loading instead of an empty state and ignores late responses for previous filters', async () => {
  const old = deferred();
  const newer = deferred();
  http.mockReturnValueOnce(old.promise).mockReturnValueOnce(newer.promise);
  mount();
  expect(screen.getByRole('status')).toHaveTextContent('Loading Bookings');
  expect(screen.queryByText('No bookings found')).toBeNull();
  change('Booking type', 'HOTEL');
  await waitFor(() => expect(http).toHaveBeenCalledTimes(2));
  await act(async () => newer.resolve(page([row('New hotel', { type: 'HOTEL' })])));
  await screen.findByText('New hotel');
  await act(async () => old.resolve(page([row('Old flight')])));
  expect(screen.queryByText('Old flight')).toBeNull();
  expect(screen.getByText('New hotel')).toBeVisible();
});

it('hides the previous filter result while its replacement is loading', async () => {
  mount(); await loaded();
  const pending = deferred();
  http.mockReturnValueOnce(pending.promise);
  change('Booking type', 'HOTEL');
  expect(screen.queryByText('Synthetic flight')).toBeNull();
  expect(screen.getByRole('status')).toHaveTextContent('Loading Bookings');
  await act(async () => pending.resolve(page([row('Hotel', { type: 'HOTEL' })])));
  await loaded();
});

it.each([0, 10, 11])('handles server totals of %s and disables unavailable pagination controls', async (total) => {
  http.mockImplementation(async (url) => {
    const number = Number(new URL(url, 'http://local').searchParams.get('page'));
    return page(Array.from({ length: Math.min(10, Math.max(0, total - (number - 1) * 10)) }, (_, i) => row('Booking ' + ((number - 1) * 10 + i))), number, total);
  });
  mount();
  if (total === 0) {
    await screen.findByText('No bookings found');
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).toBeNull();
  } else {
    await loaded();
    expect(screen.getByRole('button', { name: 'Previous page' })).toBeDisabled();
    if (total === 10) expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
    else {
      click('Next page'); await screen.findByText('Results 11–11 of 11');
      expect(urls().at(-1)).toBe('/api/admin/bookings?page=2&limit=10');
      expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
      click('Previous page'); await screen.findByText('Results 1–10 of 11');
    }
  }
});

it('shows a filtered empty state with a usable clear control', async () => {
  mount(); await loaded();
  http.mockResolvedValueOnce(page([]));
  change('Booking status', 'EXPIRED');
  await screen.findByText('No matching bookings');
  click('Clear filters'); await loaded();
  await waitFor(() => expect(urls().at(-1)).toBe(initial));
});

it.each(['server', 'network'])('shows a safe %s error and retries the identical current page and filters', async (kind) => {
  http.mockImplementation(async (url) => page([row()], Number(new URL(url, 'http://local').searchParams.get('page')), 11));
  mount(); await loaded();
  change('Booking type', 'HOTEL'); await loaded();
  http.mockImplementationOnce(async () => {
    if (kind === 'network') throw new TypeError('Failed to fetch');
    return Response.json({ statusCode: 500, message: 'Sensitive backend stack trace' }, { status: 500 });
  });
  click('Next page'); await screen.findByRole('alert');
  expect(screen.queryByText('Sensitive backend stack trace')).toBeNull();
  const failed = urls().at(-1);
  click('Try again'); await loaded();
  expect(urls().at(-1)).toBe(failed);
  expect(failed).toBe('/api/admin/bookings?type=HOTEL&page=2&limit=10');
});

it('recovers when revalidation makes the current page unavailable', async () => {
  http.mockImplementation(async (url) => page([row()], Number(new URL(url, 'http://local').searchParams.get('page')), 11));
  mount(); await loaded();
  click('Next page'); await screen.findByText('Page 2 of 2');
  http.mockResolvedValueOnce(Response.json({}, { status: 500 }));
  // Shared SWR revalidation is also triggered by coming back online.
  await act(async () => { window.dispatchEvent(new Event('offline')); window.dispatchEvent(new Event('online')); });
  await screen.findByRole('alert');
  http.mockImplementation(async (url) => url.includes('page=2') ? page([], 2, 1) : page([row('Remaining')], 1, 1));
  click('Try again');
  await screen.findByText('Remaining');
  await waitFor(() => expect(urls().at(-1)).toBe(initial));
  expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled();
});

it('uses existing session refresh and unauthorized behavior on an expired session', async () => {
  const redirect = vi.fn(); setUnauthorizedHandler(redirect);
  http.mockResolvedValue(Response.json({}, { status: 401 }));
  mount(); await screen.findByRole('alert');
  expect(urls()).toEqual([initial, '/api/auth/refresh']);
  expect(redirect).toHaveBeenCalledOnce();
  expect(screen.queryByRole('table')).toBeNull();
});

it('renders a denied response safely without showing booking records', async () => {
  http.mockResolvedValueOnce(Response.json({ message: 'Administrator role required' }, { status: 403 }));
  mount(); await screen.findByRole('alert');
  expect(http).toHaveBeenCalledTimes(1);
  expect(screen.queryByRole('table')).toBeNull();
});

it('removes loaded records when authorization is revoked', async () => {
  const view = mount(); await loaded();
  auth.user = null; view.refreshAuth();
  expect(screen.queryByRole('table')).toBeNull();
  expect(http).toHaveBeenCalledTimes(1);
  expect(router.replace).toHaveBeenCalledWith('/login?returnTo=%2Fadmin%2Fbookings');
});

it('shows backend validation details on their matching filter controls', async () => {
  http.mockResolvedValueOnce(Response.json({ statusCode: 400, message: 'Validation failed', details: [
    { field: 'dateFrom', message: 'Choose a supported creation date.' },
    { field: 'type', message: 'Choose a supported booking type.' },
    { field: 'status', message: 'Choose a supported booking status.' },
  ] }, { status: 400 }));
  mount(); await screen.findByRole('alert');
  expect(screen.getByLabelText('Created from (UTC)')).toHaveAccessibleDescription('Inclusive booking creation date. Choose a supported creation date.');
  expect(screen.getByLabelText('Booking type')).toHaveAccessibleDescription('Choose a supported booking type.');
  expect(screen.getByLabelText('Booking status')).toHaveAccessibleDescription('Choose a supported booking status.');
});
