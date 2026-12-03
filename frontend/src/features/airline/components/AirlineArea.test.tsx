import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SWRConfig } from 'swr';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import { ApiError } from '@/lib/api';
import { updateAirline } from '../api';
import { AirlineAreaShell } from './AirlineAreaShell';
import { AirlineHome } from './AirlineHome';
import { AirlineProfile } from './AirlineProfile';

vi.mock('../api', async (original) => ({ ...(await original<typeof import('../api')>()), updateAirline: vi.fn() }));
let pathname = '/airline';
vi.mock('next/navigation', () => ({ usePathname: () => pathname }));
vi.mock('@/components/ToastProvider', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('@/components/ConfirmProvider', () => ({ useConfirm: () => vi.fn() }));
let auth: { user: { airlineId?: string } | null; loading: boolean } = { user: { airlineId: 'a1' }, loading: false };
vi.mock('@/components/AuthProvider', () => ({ useAuth: () => auth }));

const airline = { id: 'a1', name: 'Misr Air', code: 'MS', isActive: true, logoUrl: undefined };
const swr = (node: React.ReactNode) => <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>{node}</SWRConfig>;

beforeEach(() => {
  pathname = '/airline';
  auth = { user: { airlineId: 'a1' }, loading: false };
  vi.mocked(updateAirline).mockReset();
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify(airline), { status: 200 }))));
});

describe('airline navigation (GEN-17)', () => {
  it('marks the flights list as current on the list page', () => {
    pathname = '/airline/flights';
    render(<AirlineAreaShell>x</AirlineAreaShell>);
    expect(screen.getByRole('link', { name: 'My flights' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'New flight' })).not.toHaveAttribute('aria-current');
  });

  it('marks only the most specific link as the current page', () => {
    pathname = '/airline/flights/new';
    render(<AirlineAreaShell>x</AirlineAreaShell>);
    expect(screen.getByRole('link', { name: 'New flight' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'My flights' })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('link', { name: 'Overview' })).not.toHaveAttribute('aria-current');
  });
});

describe('AirlineHome (FLT-01)', () => {
  it('shows the airline and the flight counts the server loaded', () => {
    render(swr(<AirlineHome initial={{ airlineId: 'a1', airline: airline as never, counts: { SCHEDULED: 4, DEPARTED: 2, CANCELLED: 1 } }} />));
    expect(screen.getByRole('heading', { level: 1, name: 'Misr Air' })).toBeInTheDocument();
    expect(screen.getByText('Scheduled flights').previousSibling).toHaveTextContent('4');
    expect(screen.getByRole('link', { name: 'New flight' })).toHaveAttribute('href', '/airline/flights/new');
  });

  it('loads the airline in the browser when the server could not, with a retry on failure', async () => {
    vi.mocked(fetch).mockResolvedValueOnce(new Response(JSON.stringify({ statusCode: 503, message: 'Service Unavailable' }), { status: 503 }));
    render(swr(<AirlineHome initial={{ airlineId: null }} />));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });

  it('explains when the account has no airline', () => {
    auth = { user: { airlineId: undefined }, loading: false };
    render(swr(<AirlineHome initial={{ airlineId: null }} />));
    expect(screen.getByText(/not linked to an airline/)).toBeInTheDocument();
  });
});

describe('AirlineProfile (FLT-01)', () => {
  it('saves the changed name and code', async () => {
    vi.mocked(updateAirline).mockResolvedValue(airline as never);
    const user = userEvent.setup();
    render(swr(<AirlineProfile />));
    const name = await screen.findByLabelText(/Airline name/);
    await user.clear(name);
    await user.type(name, 'Misr Air Cargo');
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    await waitFor(() => expect(updateAirline).toHaveBeenCalledWith('a1', { name: 'Misr Air Cargo', code: 'MS' }));
  });

  it('checks the code shape before sending and shows a server refusal on the code field', async () => {
    const user = userEvent.setup();
    render(swr(<AirlineProfile />));
    const code = await screen.findByLabelText(/Airline code/);
    await user.clear(code);
    await user.type(code, 'M');
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText(/2 or 3 letters or digits, like MS/)).toBeInTheDocument();
    expect(updateAirline).not.toHaveBeenCalled();

    const details = [{ field: 'code', message: 'That airline code is already used.' }];
    vi.mocked(updateAirline).mockRejectedValue(new ApiError(400, 'Bad Request', details, undefined, { statusCode: 400, message: 'Bad Request', details }));
    await user.clear(code);
    await user.type(code, 'EG');
    await user.click(screen.getByRole('button', { name: 'Save profile' }));
    expect(await screen.findByText('That airline code is already used.')).toBeInTheDocument();
  });
});
