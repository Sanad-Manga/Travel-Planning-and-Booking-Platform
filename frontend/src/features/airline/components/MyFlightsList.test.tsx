import { render, screen } from '@testing-library/react';
import { SWRConfig } from 'swr';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { swrDefaults } from '@/api/useApi';
import type { MyFlight, MyFlightsPage } from '../api';
import { MyFlightsList } from './MyFlightsList';

vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));

function flight(id: string, flightNumber: string, status: MyFlight['status']): MyFlight {
  return {
    id,
    airlineId: 'airline-1',
    flightNumber,
    departureAirport: 'CAI',
    arrivalAirport: 'JFK',
    departureAt: '2027-01-10T12:30:00.000Z',
    arrivalAt: '2027-01-10T20:45:00.000Z',
    departureLocal: '2027-01-10T14:30:00+02:00',
    arrivalLocal: '2027-01-10T15:45:00-05:00',
    departureTimeZone: 'Africa/Cairo',
    arrivalTimeZone: 'America/New_York',
    status,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
  };
}

function page(items: MyFlight[], currentPage = 1, totalPages = items.length ? 1 : 0): MyFlightsPage {
  return { items, page: currentPage, limit: 10, total: items.length, totalPages };
}

function renderList(props: { page?: number; initialData?: MyFlightsPage }) {
  return render(
    <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>
      <MyFlightsList page={props.page ?? 1} initialData={props.initialData} />
    </SWRConfig>,
  );
}

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
});

describe('MyFlightsList (FLT-30)', () => {
  it('shows every returned flight with its status, local times, and view link', () => {
    renderList({
      initialData: page([
        flight('scheduled-1', 'MS101', 'SCHEDULED'),
        flight('departed-1', 'MS202', 'DEPARTED'),
        flight('cancelled-1', 'MS303', 'CANCELLED'),
      ]),
    });

    expect(screen.getByRole('heading', { level: 1, name: 'My flights' })).toBeInTheDocument();
    expect(screen.getByRole('list', { name: 'My flights' })).toBeInTheDocument();
    expect(screen.getByText('Scheduled')).toBeInTheDocument();
    expect(screen.getByText('Departed')).toBeInTheDocument();
    expect(screen.getByText('Cancelled')).toBeInTheDocument();
    expect(screen.getAllByText(/10 Jan 2027, 14:30/)).toHaveLength(3);
    expect(screen.getAllByText(/10 Jan 2027, 15:45/)).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'View flight MS101' })).toHaveAttribute('href', '/airline/flights/scheduled-1');
    expect(screen.getByRole('link', { name: 'View bookings and passengers for flight MS101' })).toHaveAttribute(
      'href',
      '/airline/flights/scheduled-1/bookings',
    );
  });

  it('shows an actionable empty state when the airline has no flights', () => {
    renderList({ initialData: page([]) });

    expect(screen.getByRole('heading', { name: 'No flights yet' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Create a flight' })).toHaveAttribute('href', '/airline/flights/new');
  });

  it('shows previous and next links when the response has multiple pages', () => {
    renderList({ page: 2, initialData: page([flight('flight-2', 'MS202', 'SCHEDULED')], 2, 3) });

    expect(screen.getByRole('link', { name: 'Previous page' })).toHaveAttribute('href', '/airline/flights');
    expect(screen.getByRole('link', { name: 'Next page' })).toHaveAttribute('href', '/airline/flights?page=3');
    expect(screen.getByText('Page 2 of 3')).toBeInTheDocument();
  });

  it('shows a retryable error when the list cannot be loaded', async () => {
    vi.mocked(fetch).mockResolvedValue(
      new Response(JSON.stringify({ statusCode: 503, message: 'Service Unavailable' }), { status: 503 }),
    );
    renderList({});

    expect(await screen.findByRole('alert')).toHaveTextContent("We couldn’t load your flights");
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });
});
