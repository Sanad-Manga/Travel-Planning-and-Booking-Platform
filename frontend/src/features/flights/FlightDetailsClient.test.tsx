import type { PropsWithChildren } from 'react';
import { render, screen } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import type { FlightDetails } from '@/api/flights';
import { FlightDetailsClient } from './FlightDetailsClient';

const auth = vi.hoisted(() => ({ user: null as { id: string; role: string } | null, loading: false }));

vi.mock('@/components/AuthProvider', () => ({ useAuth: () => auth }));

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
    {
      cabinClass: 'BUSINESS',
      priceCents: 120000,
      availableSeats: 0,
      baggageAllowance: { freeBags: 2, maxBagWeightKg: 32 },
    },
  ],
  baggagePolicy: { maxExtraBags: 2, extraBagPriceCents: 3000, currency: 'USD' },
  cancellationPolicy: {
    cancellationTiers: [
      { daysBeforeThreshold: 14, refundPercent: 100 },
      { daysBeforeThreshold: 0, refundPercent: 0 },
    ],
  },
};

const fetchMock = vi.fn(async () => Response.json({ statusCode: 404, message: 'Flight not found' }, { status: 404 }));

function wrapper({ children }: PropsWithChildren) {
  return <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>{children}</SWRConfig>;
}

function renderFlight(overrides: Partial<Parameters<typeof FlightDetailsClient>[0]> = {}) {
  return render(<FlightDetailsClient id="flight-1" initialFlight={flight} {...overrides} />, { wrapper });
}

beforeEach(() => {
  auth.user = null;
  auth.loading = false;
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('FlightDetailsClient (FLT-17)', () => {
  it('shows the airline, route, local times, duration, every cabin and the cancellation policy', () => {
    renderFlight();

    expect(screen.getByRole('heading', { name: 'Test Air ZT100' })).toBeInTheDocument();
    expect(screen.getByText('Cairo International Airport (CAI)')).toBeInTheDocument();
    expect(screen.getByText('John F. Kennedy International Airport (JFK)')).toBeInTheDocument();
    expect(screen.getByText(/14:30/)).toBeInTheDocument();
    expect(screen.getByText(/19:45/)).toBeInTheDocument();
    expect(screen.getByText('12h 15m')).toBeInTheDocument();

    expect(screen.getByText('Economy')).toBeInTheDocument();
    expect(screen.getByText(/450\.00/)).toBeInTheDocument();
    expect(screen.getByText('12 seats left')).toBeInTheDocument();
    expect(screen.getByText('1 free checked bag up to 23 kg')).toBeInTheDocument();

    expect(screen.getByText('Business')).toBeInTheDocument();
    expect(screen.getByText(/1,200\.00/)).toBeInTheDocument();
    expect(screen.getByText('Sold out')).toBeInTheDocument();
    expect(screen.getByText('2 free checked bags up to 32 kg each')).toBeInTheDocument();

    expect(screen.getByText('Cancelling 14 days or more before departure: 100% refund')).toBeInTheDocument();
    expect(screen.getByText('Any other cancellation before departure: 0% refund')).toBeInTheDocument();
  });

  it('sends a guest to sign in first, and the return link leads back to the booking', () => {
    renderFlight();

    expect(screen.getByRole('link', { name: 'Book Economy on ZT100' })).toHaveAttribute(
      'href',
      '/login?returnTo=%2Fflights%2Fflight-1%2Fbook%3FcabinClass%3DECONOMY%26passengers%3D1',
    );
  });

  it('sends a logged-in traveller straight to the booking wizard with the passenger count', () => {
    auth.user = { id: 'user-1', role: 'USER' };
    renderFlight({ passengers: 2 });

    expect(screen.getByRole('link', { name: 'Book Economy on ZT100' })).toHaveAttribute(
      'href',
      '/flights/flight-1/book?cabinClass=ECONOMY&passengers=2',
    );
    expect(screen.getByText('$900.00 for 2 passengers')).toBeInTheDocument();
  });

  it('does not offer a sold-out cabin', () => {
    renderFlight();

    expect(screen.queryByRole('link', { name: 'Book Business on ZT100' })).not.toBeInTheDocument();
  });

  it('offers a cabin with exactly enough seats for the party', () => {
    renderFlight({ passengers: 12 });

    expect(screen.getByRole('link', { name: 'Book Economy on ZT100' })).toBeInTheDocument();
  });

  it('hides Book when the cabin has fewer seats than the party', () => {
    renderFlight({
      passengers: 12,
      initialFlight: {
        ...flight,
        cabins: [{ ...flight.cabins[0], availableSeats: 11 }],
      },
    });

    expect(screen.queryByRole('link', { name: 'Book Economy on ZT100' })).not.toBeInTheDocument();
    expect(screen.getByText('Only 11 seats left for 12 passengers.')).toBeInTheDocument();
  });

  it('shows the status and no Book action for a cancelled flight', () => {
    renderFlight({ initialFlight: { ...flight, status: 'CANCELLED' } });

    expect(screen.getByText('Cancelled')).toBeInTheDocument();
    expect(screen.getByText('This flight is cancelled and can no longer be booked.')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /^Book / })).not.toBeInTheDocument();
  });

  it('shows a friendly not-found when the flight does not exist', async () => {
    render(<FlightDetailsClient id="missing" />, { wrapper });

    expect(await screen.findByRole('heading', { name: 'Flight not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Search flights' })).toHaveAttribute('href', '/flights');
  });

  it('shows an error with a retry when the flight cannot be loaded', async () => {
    fetchMock.mockResolvedValue(Response.json({ statusCode: 500, message: 'Internal server error' }, { status: 500 }));
    render(<FlightDetailsClient id="flight-1" />, { wrapper });

    expect(await screen.findByText('We couldn’t load this flight')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
