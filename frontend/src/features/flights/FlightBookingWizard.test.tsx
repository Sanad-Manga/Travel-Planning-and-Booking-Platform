import type { PropsWithChildren } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import type { FlightDetails } from '@/api/flights';
import { ApiError } from '@/lib/api';
import { FlightBookingWizard } from './FlightBookingWizard';
import { MAX_PASSENGERS } from './searchParams';

const auth = vi.hoisted(() => ({
  user: { id: 'user-1', role: 'USER', email: 'amina@example.com', emailVerified: true } as {
    id: string;
    role: string;
    email: string;
    emailVerified: boolean;
  } | null,
}));
const router = vi.hoisted(() => ({ push: vi.fn() }));
const create = vi.hoisted(() => vi.fn());

vi.mock('@/components/AuthProvider', () => ({ useAuth: () => auth }));
vi.mock('next/navigation', () => ({ useRouter: () => router }));
vi.mock('@/api/flightBookings', () => ({ createFlightBooking: create }));

const flight: FlightDetails = {
  id: 'flight-1',
  airline: { id: 'airline-1', name: 'Test Air', code: 'ZT' },
  flightNumber: 'ZT100',
  departureAirport: { iataCode: 'CAI', name: 'Cairo International Airport', timeZone: 'Africa/Cairo' },
  arrivalAirport: { iataCode: 'JFK', name: 'John F. Kennedy International Airport', timeZone: 'America/New_York' },
  departureAt: '2026-12-01T12:30:00.000Z',
  departureLocal: '2026-12-01T14:30:00+02:00',
  arrivalAt: '2026-12-02T00:45:00.000Z',
  arrivalLocal: '2026-12-01T19:45:00-05:00',
  durationMinutes: 735,
  currency: 'USD',
  status: 'SCHEDULED',
  cabins: [
    {
      cabinClass: 'ECONOMY',
      priceCents: 45000,
      availableSeats: 12,
      baggageAllowance: { freeBags: 1, maxBagWeightKg: 23 },
    },
  ],
  baggagePolicy: { maxExtraBags: 2, extraBagPriceCents: 3000, currency: 'USD' },
  cancellationPolicy: { cancellationTiers: [] },
};

function wrapper({ children }: PropsWithChildren) {
  return <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>;
}

function renderWizard(overrides: Partial<Parameters<typeof FlightBookingWizard>[0]> = {}) {
  return render(<FlightBookingWizard id="flight-1" cabinClass="ECONOMY" passengers={1} initialFlight={flight} {...overrides} />, {
    wrapper,
  });
}

function fillDetails() {
  fireEvent.change(screen.getByLabelText(/Full name/), { target: { value: 'Amina Example' } });
  fireEvent.change(screen.getByLabelText(/Date of birth/), { target: { value: '1990-05-21' } });
  fireEvent.change(screen.getByLabelText(/Passport or ID number/), { target: { value: 'P1234567' } });
}

function goToSummary() {
  fillDetails();
  fireEvent.click(screen.getByRole('button', { name: 'Continue to baggage' }));
  fireEvent.click(screen.getByRole('button', { name: 'Continue to summary' }));
}

beforeEach(() => {
  auth.user = { id: 'user-1', role: 'USER', email: 'amina@example.com', emailVerified: true };
  router.push.mockReset();
  create.mockReset();
  vi.stubGlobal('fetch', vi.fn(async () => Response.json({ message: 'not used' }, { status: 500 })));
});

afterEach(() => vi.unstubAllGlobals());

describe('FlightBookingWizard (FLT-19 / FLT-21 / FLT-22)', () => {
  it('starts with passenger details and shows the fare type from the date of birth', () => {
    renderWizard();

    expect(screen.getByRole('heading', { name: 'Book your flight' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Passenger 1' })).toBeInTheDocument();
    expect(screen.getByText('Fare type set from the date of birth')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText(/Date of birth/), { target: { value: '1990-05-21' } });
    expect(screen.getByText('Adult (12 or older)')).toBeInTheDocument();
  });

  it('creates one passenger form per traveller', () => {
    renderWizard({ passengers: 2 });
    expect(screen.getByRole('heading', { name: 'Passenger 1' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Passenger 2' })).toBeInTheDocument();
  });

  it('adds and removes passengers inside the form', () => {
    renderWizard();
    expect(screen.getByRole('button', { name: 'Remove passenger 1' })).toBeDisabled();

    fireEvent.click(screen.getByRole('button', { name: 'Add passenger' }));
    expect(screen.getByRole('heading', { name: 'Passenger 2' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Remove passenger 1' })).toBeEnabled();

    fireEvent.click(screen.getByRole('button', { name: 'Remove passenger 1' }));
    expect(screen.queryByRole('heading', { name: 'Passenger 2' })).not.toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Passenger 1' })).toBeInTheDocument();
  });

  it('caps a hand-edited passenger count at the booking maximum', () => {
    renderWizard({ passengers: 500 });

    expect(screen.getAllByRole('heading', { name: /^Passenger \d+$/ })).toHaveLength(MAX_PASSENGERS);
    expect(screen.getByRole('heading', { name: `Passenger ${MAX_PASSENGERS}` })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add passenger' })).toBeDisabled();
  });

  it('keeps the traveller on step 1 until every required field is filled', () => {
    renderWizard();
    fireEvent.click(screen.getByRole('button', { name: 'Continue to baggage' }));

    expect(screen.getByText('Enter the passenger’s full name.')).toBeInTheDocument();
    expect(screen.getByText('Enter the date of birth.')).toBeInTheDocument();
    expect(screen.getByText('Enter the passport or ID number.')).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Baggage for passenger 1' })).not.toBeInTheDocument();
  });

  it('adds an extra bag and shows it with the fare and baggage fee in the summary', () => {
    renderWizard();
    fillDetails();
    fireEvent.click(screen.getByRole('button', { name: 'Continue to baggage' }));

    expect(screen.getByRole('heading', { name: 'Baggage for Amina Example' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Add extra bag' }));
    fireEvent.change(screen.getByLabelText(/Extra bag 1 weight \(kg\)/), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue to summary' }));

    expect(screen.getByRole('heading', { name: 'Your flights' })).toBeInTheDocument();
    expect(screen.getByText('Test Air ZT100 · Economy')).toBeInTheDocument();
    expect(screen.getByText('1 extra bag (20 kg)')).toBeInTheDocument();
    expect(screen.getByText('$450.00')).toBeInTheDocument();
    expect(screen.getByText('$30.00')).toBeInTheDocument();
    expect(screen.getByText('$480.00')).toBeInTheDocument();
  });

  it('confirms through POST /api/flight-bookings and goes to checkout with the booking id', async () => {
    create.mockResolvedValue({ id: 'booking-1' });
    renderWizard();
    goToSummary();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm and hold seats' }));

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create).toHaveBeenCalledWith({
      flightId: 'flight-1',
      cabinClass: 'ECONOMY',
      passengers: [
        {
          fullName: 'Amina Example',
          dateOfBirth: '1990-05-21',
          passportOrIdNumber: 'P1234567',
        },
      ],
    });
    await waitFor(() => expect(router.push).toHaveBeenCalledWith('/checkout/flight/booking-1'));
  });

  it('sends a round trip as two segments with the outbound first', async () => {
    const returnFlight: FlightDetails = {
      ...flight,
      id: 'flight-2',
      flightNumber: 'ZT101',
      departureAirport: flight.arrivalAirport,
      arrivalAirport: flight.departureAirport,
      cabins: [{ ...flight.cabins[0], cabinClass: 'BUSINESS', priceCents: 120000 }],
    };
    create.mockResolvedValue({ id: 'booking-2' });
    renderWizard({ returnId: 'flight-2', returnCabinClass: 'BUSINESS', initialReturnFlight: returnFlight });
    goToSummary();

    expect(screen.getByText('Test Air ZT101 · Business')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Confirm and hold seats' }));

    await waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(create.mock.calls[0][0].segments).toEqual([
      { flightId: 'flight-1', cabinClass: 'ECONOMY' },
      { flightId: 'flight-2', cabinClass: 'BUSINESS' },
    ]);
  });

  it('tells an unverified traveller to verify first and does not let them confirm', () => {
    auth.user = { id: 'user-1', role: 'USER', email: 'amina@example.com', emailVerified: false };
    renderWizard();

    expect(screen.getByText('Verify your email before booking')).toBeInTheDocument();
    goToSummary();
    expect(screen.getByRole('button', { name: 'Confirm and hold seats' })).toBeDisabled();
  });

  it('shows the backend sold-out message and stays on the summary', async () => {
    create.mockRejectedValue(
      new ApiError(409, 'Not enough seats available on this flight', [], null, {
        statusCode: 409,
        message: 'Not enough seats available on this flight',
      }),
    );
    renderWizard();
    goToSummary();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm and hold seats' }));

    expect(await screen.findByText('Not enough seats available on this flight')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Confirm and hold seats' })).toBeInTheDocument();
  });

  it('shows the backend verify-email 403 as a verification warning', async () => {
    create.mockRejectedValue(
      new ApiError(403, 'Verify your email before booking', [{ field: 'emailVerified', message: 'EMAIL_NOT_VERIFIED' }]),
    );
    renderWizard();
    goToSummary();

    fireEvent.click(screen.getByRole('button', { name: 'Confirm and hold seats' }));

    expect(await screen.findByText('Verify your email before booking.')).toBeInTheDocument();
    expect(screen.getByText('Verify your email before booking')).toBeInTheDocument();
  });

  it('returns to the baggage step when the backend reports a bag weight error', async () => {
    const details = [{ field: 'passengers.0.extraBags.0.weightKg', message: 'weightKg must be at most 23 kg for flight segment 1' }];
    create.mockRejectedValue(
      new ApiError(400, 'Validation failed', details, null, { statusCode: 400, message: 'Validation failed', details }),
    );
    renderWizard();
    fillDetails();
    fireEvent.click(screen.getByRole('button', { name: 'Continue to baggage' }));
    fireEvent.click(screen.getByRole('button', { name: 'Add extra bag' }));
    fireEvent.change(screen.getByLabelText(/Extra bag 1 weight \(kg\)/), { target: { value: '20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Continue to summary' }));

    fireEvent.click(screen.getByRole('button', { name: 'Confirm and hold seats' }));

    expect(await screen.findByRole('heading', { name: 'Baggage for Amina Example' })).toBeInTheDocument();
    expect(screen.getByText('weightKg must be at most 23 kg for flight segment 1')).toBeInTheDocument();
  });
});
