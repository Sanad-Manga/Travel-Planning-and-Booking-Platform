import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { FlightBookingDetails } from '@/api/flightBookings';
import { ApiError } from '@/lib/api';
import { flightBookingSummary } from './flightBookingTestData';
import { FlightBookingSeatSelection } from './FlightBookingSeatSelection';

const mocks = vi.hoisted(() => ({
  useApi: vi.fn(),
  selectSeat: vi.fn(),
  mutateSeatMap: vi.fn(),
}));

vi.mock('@/api/useApi', () => ({ useApi: (...args: unknown[]) => mocks.useApi(...args) }));
vi.mock('@/api/flightBookings', () => ({
  flightBookingSeatMapKey: (id: string, query: { flightId?: string }) =>
    `/api/flight-bookings/${id}/seat-map?flightId=${query.flightId}`,
  selectFlightBookingSeat: (...args: unknown[]) => mocks.selectSeat(...args),
}));

const passengers: FlightBookingDetails['passengers'] = [
  flightBookingSummary.passengers[0]!,
  {
    ...flightBookingSummary.passengers[0]!,
    fullName: 'Infant Example',
    passengerType: 'INFANT',
  },
];

const seats = [
  { seat: '1A', status: 'FREE' as const },
  { seat: '1B', status: 'TAKEN' as const },
  { seat: '1C', status: 'YOURS' as const },
];

const onSelectionUpdated = vi.fn();

beforeEach(() => {
  mocks.useApi.mockReset().mockReturnValue({
    data: { bookingId: 'booking-1', flightId: 'flight-1', cabinClass: 'ECONOMY', seats },
    error: undefined,
    isLoading: false,
    mutate: mocks.mutateSeatMap,
  });
  mocks.selectSeat.mockReset();
  mocks.mutateSeatMap.mockReset().mockResolvedValue(undefined);
  onSelectionUpdated.mockReset();
});

describe('FlightBookingSeatSelection (FLT-28)', () => {
  it('shows free, taken and already-assigned seats and assigns a free seat to the selected passenger', async () => {
    mocks.selectSeat.mockResolvedValue({
      bookingId: 'booking-1',
      seatSelections: [{ flightId: 'flight-1', passengerIndex: 0, seat: '1A' }],
    });

    render(
      <FlightBookingSeatSelection
        id="booking-1"
        segments={flightBookingSummary.segments}
        passengers={passengers}
        seatSelections={[]}
        onSelectionUpdated={onSelectionUpdated}
      />,
    );

    expect(screen.getByRole('button', { name: 'Seat 1B, taken' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Seat 1C, assigned to another passenger on this booking' })).toBeDisabled();
    expect(screen.getByRole('option', { name: 'Infant Example (infant)' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Seat 1A, free. Choose for Amina Example' }));

    await waitFor(() => {
      expect(mocks.selectSeat).toHaveBeenCalledWith('booking-1', {
        seat: '1A',
        passengerIndex: 0,
        flightId: 'flight-1',
      });
    });
    expect(onSelectionUpdated).toHaveBeenCalledWith([
      { flightId: 'flight-1', passengerIndex: 0, seat: '1A' },
    ]);
    expect(await screen.findByRole('status')).toHaveTextContent('1A selected for Amina Example.');
  });

  it('shows a taken-seat conflict returned by the backend and offers a map refresh', async () => {
    mocks.selectSeat.mockRejectedValue(new ApiError(
      409,
      'Seat 1A is already taken',
      [],
      null,
      { statusCode: 409, message: 'Seat 1A is already taken' },
    ));

    render(
      <FlightBookingSeatSelection
        id="booking-1"
        segments={flightBookingSummary.segments}
        passengers={passengers}
        seatSelections={[]}
        onSelectionUpdated={onSelectionUpdated}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Seat 1A, free. Choose for Amina Example' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Seat 1A is already taken');
    fireEvent.click(screen.getByRole('button', { name: 'Refresh seat map' }));
    expect(mocks.mutateSeatMap).toHaveBeenCalledOnce();
    expect(onSelectionUpdated).not.toHaveBeenCalled();
  });

  it('moves an existing passenger seat and updates the old and new seat statuses', async () => {
    const assigned = [{ flightId: 'flight-1', passengerIndex: 0, seat: '1A' }];
    mocks.useApi.mockReturnValue({
      data: {
        bookingId: 'booking-1',
        flightId: 'flight-1',
        cabinClass: 'ECONOMY',
        seats: [
          { seat: '1A', status: 'YOURS' as const },
          { seat: '1B', status: 'TAKEN' as const },
          { seat: '1C', status: 'FREE' as const },
        ],
      },
      error: undefined,
      isLoading: false,
      mutate: mocks.mutateSeatMap,
    });
    mocks.selectSeat.mockResolvedValue({
      bookingId: 'booking-1',
      seatSelections: [{ flightId: 'flight-1', passengerIndex: 0, seat: '1C' }],
    });

    render(
      <FlightBookingSeatSelection
        id="booking-1"
        segments={flightBookingSummary.segments}
        passengers={passengers}
        seatSelections={assigned}
        onSelectionUpdated={onSelectionUpdated}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Seat 1C, free. Choose for Amina Example' }));

    await waitFor(() => expect(mocks.mutateSeatMap).toHaveBeenCalledWith(
      expect.objectContaining({
        seats: [
          { seat: '1A', status: 'FREE' },
          { seat: '1B', status: 'TAKEN' },
          { seat: '1C', status: 'YOURS' },
        ],
      }),
      { revalidate: false },
    ));
    expect(mocks.selectSeat).toHaveBeenCalledWith('booking-1', {
      seat: '1C',
      passengerIndex: 0,
      flightId: 'flight-1',
    });
  });

  it('explains that infants do not need seats and omits the seat map when there are no eligible passengers', () => {
    render(
      <FlightBookingSeatSelection
        id="booking-1"
        segments={flightBookingSummary.segments}
        passengers={[passengers[1]!]}
        seatSelections={[]}
        onSelectionUpdated={onSelectionUpdated}
      />,
    );

    expect(screen.getByText('Infants do not occupy seats, so no seat selection is needed.')).toBeInTheDocument();
    expect(mocks.useApi).not.toHaveBeenCalled();
  });
});
