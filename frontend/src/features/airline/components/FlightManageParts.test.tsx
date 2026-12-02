import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import { ApiError } from '@/lib/api';
import { addCabin, cancelFlight, updateCabin, updateFlight, type Cabin, type FlightDetails } from '../api';
import { CabinForm } from './CabinForm';
import { CancelFlightPanel } from './CancelFlightPanel';
import { FlightTimesForm } from './FlightTimesForm';

vi.mock('../api', () => ({ addCabin: vi.fn(), updateCabin: vi.fn(), updateFlight: vi.fn(), cancelFlight: vi.fn() }));
const toastSuccess = vi.fn();
vi.mock('@/components/ToastProvider', () => ({ useToast: () => ({ success: toastSuccess, error: vi.fn() }) }));
vi.mock('@/components/ConfirmProvider', () => ({
  useConfirm: () => async (options: { onConfirm?: () => Promise<void> }) => {
    await options.onConfirm?.();
    return true;
  },
}));

const airports = [
  { id: '1', iataCode: 'CAI', name: 'Cairo International Airport', city: { cityId: 'cairo', name: 'Cairo' }, country: { code: 'EG', name: 'Egypt' }, timeZone: 'Africa/Cairo' },
  { id: '2', iataCode: 'JFK', name: 'John F. Kennedy International Airport', city: { cityId: 'nyc', name: 'New York' }, country: { code: 'US', name: 'United States' }, timeZone: 'America/New_York' },
];
const flight = {
  id: 'f1',
  flightNumber: 'MS777',
  departureAirport: { iataCode: 'CAI', name: 'Cairo', timeZone: 'Africa/Cairo' },
  arrivalAirport: { iataCode: 'JFK', name: 'JFK', timeZone: 'America/New_York' },
  departureLocal: '2026-12-01T14:30:00+02:00',
  arrivalLocal: '2026-12-01T19:45:00-05:00',
} as unknown as FlightDetails;
const cabin = { id: 'c1', flightId: 'f1', cabinClass: 'ECONOMY', totalSeats: 100, bookedSeats: 7, heldSeats: 1, availableSeats: 92, priceCents: 45000, currency: 'USD', freeBags: 1, maxBagWeightKg: 23 } as Cabin;
const swr = (node: React.ReactNode) => <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>{node}</SWRConfig>;

beforeEach(() => {
  vi.mocked(addCabin).mockReset();
  vi.mocked(updateCabin).mockReset();
  vi.mocked(updateFlight).mockReset();
  vi.mocked(cancelFlight).mockReset();
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify({ items: airports, page: 1, limit: 50, total: 2, totalPages: 1 }), { status: 200 }))));
});
afterEach(() => vi.unstubAllGlobals());

describe('FlightTimesForm (FLT-05)', () => {
  it('starts from the flight local times and sends only what changed', async () => {
    vi.mocked(updateFlight).mockResolvedValue({});
    const onSaved = vi.fn();
    render(swr(<FlightTimesForm flight={flight} onSaved={onSaved} />));
    expect(screen.getByLabelText(/Departure time/)).toHaveValue('2026-12-01T14:30');
    fireEvent.change(screen.getByLabelText(/Departure time/), { target: { value: '2026-12-01T15:30' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(updateFlight).toHaveBeenCalledWith('f1', { departureLocalTime: '2026-12-01T15:30' }));
    expect(onSaved).toHaveBeenCalled();
  });

  it('says so when nothing changed, without calling the backend', async () => {
    render(swr(<FlightTimesForm flight={flight} onSaved={vi.fn()} />));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Nothing has changed yet.')).toBeInTheDocument();
    expect(updateFlight).not.toHaveBeenCalled();
  });

  it('puts a refusal about the airports on the airport field (409 with details)', async () => {
    vi.mocked(updateFlight).mockRejectedValue(
      new ApiError(409, 'Conflict', [{ field: 'departureAirport', message: 'Airports cannot change while a booking exists.' }], undefined, {
        statusCode: 409,
        message: 'Conflict',
        details: [{ field: 'departureAirport', message: 'Airports cannot change while a booking exists.' }],
      }),
    );
    render(swr(<FlightTimesForm flight={flight} onSaved={vi.fn()} />));
    fireEvent.change(screen.getByLabelText(/Arrival time/), { target: { value: '2026-12-01T20:45' } });
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByText('Airports cannot change while a booking exists.')).toBeInTheDocument();
  });
});

describe('CabinForm (FLT-04)', () => {
  it('adds a cabin and sends the price as integer cents', async () => {
    vi.mocked(addCabin).mockResolvedValue(cabin);
    const onDone = vi.fn();
    const user = userEvent.setup();
    render(<CabinForm flightId="f1" takenClasses={[]} currency="USD" onDone={onDone} onCancel={vi.fn()} />);
    await user.selectOptions(screen.getByLabelText(/Cabin class/), 'BUSINESS');
    await user.type(screen.getByLabelText(/^Seats/), '20');
    await user.type(screen.getByLabelText(/Price per passenger/), '1200.50');
    await user.click(screen.getByRole('button', { name: 'Add cabin' }));
    await waitFor(() => expect(addCabin).toHaveBeenCalledWith('f1', { cabinClass: 'BUSINESS', totalSeats: 20, priceCents: 120050, freeBags: 1, maxBagWeightKg: 23 }));
    expect(onDone).toHaveBeenCalled();
  });

  it('does not let a class that already exists be chosen again', () => {
    render(<CabinForm flightId="f1" takenClasses={['ECONOMY']} currency="USD" onDone={vi.fn()} onCancel={vi.fn()} />);
    expect(screen.getByRole('option', { name: /Economy \(already added\)/ })).toBeDisabled();
  });

  it('shows the seats rule on the seats field when lowering below booked seats is refused', async () => {
    const details = [{ field: 'totalSeats', message: 'Seats cannot drop below the 8 already booked or held.' }];
    vi.mocked(updateCabin).mockRejectedValue(new ApiError(409, 'Conflict', details, undefined, { statusCode: 409, message: 'Conflict', details }));
    const user = userEvent.setup();
    render(<CabinForm flightId="f1" cabin={cabin} takenClasses={['ECONOMY']} currency="USD" onDone={vi.fn()} onCancel={vi.fn()} />);
    await user.clear(screen.getByLabelText(/^Seats/));
    await user.type(screen.getByLabelText(/^Seats/), '3');
    await user.click(screen.getByRole('button', { name: 'Save cabin' }));
    expect(await screen.findByText(/cannot drop below the 8/)).toBeInTheDocument();
    expect(updateCabin).toHaveBeenCalledWith('f1', 'c1', expect.objectContaining({ totalSeats: 3, priceCents: 45000 }));
  });
});

describe('CancelFlightPanel (FLT-06)', () => {
  it('cancels after confirming and shows how many bookings were refunded', async () => {
    vi.mocked(cancelFlight).mockResolvedValue({ flightId: 'f1', status: 'CANCELLED', bookingsCancelled: 3, holdsReleased: 1, refundsIssued: 3, refundedCents: 90000, passengersNotified: 3, complete: true, pending: [] } as never);
    const onCancelled = vi.fn();
    render(<CancelFlightPanel flightId="f1" flightNumber="MS777" currency="USD" onCancelled={onCancelled} />);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel this flight' }));
    expect(await screen.findByText(/3 bookings cancelled, 1 holds released, \$900.00 refunded/)).toBeInTheDocument();
    expect(cancelFlight).toHaveBeenCalledWith('f1');
    expect(onCancelled).toHaveBeenCalled();
  });

  it('shows the error and offers a retry when the backend fails', async () => {
    vi.mocked(cancelFlight).mockRejectedValue(new ApiError(503, 'Service Unavailable', [], undefined, { statusCode: 503, message: 'Service Unavailable' }));
    render(<CancelFlightPanel flightId="f1" flightNumber="MS777" currency="USD" onCancelled={vi.fn()} />);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel this flight' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
  });
});
