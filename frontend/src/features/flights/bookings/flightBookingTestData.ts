import type {
  FlightBookingDetails,
  FlightBookingCancellation,
  FlightBookingListItem,
  FlightBookingsPage,
} from '@/api/flightBookings';

export const bookingFlight = {
  id: 'flight-1',
  airlineId: 'airline-1',
  flightNumber: 'ZT100',
  departureAirport: 'CAI',
  arrivalAirport: 'JFK',
  departureAt: '2027-01-10T12:30:00.000Z',
  arrivalAt: '2027-01-10T20:45:00.000Z',
  departureLocal: '2027-01-10T14:30:00+02:00',
  arrivalLocal: '2027-01-10T15:45:00-05:00',
  departureTimeZone: 'Africa/Cairo',
  arrivalTimeZone: 'America/New_York',
  status: 'SCHEDULED',
  createdAt: '2026-12-01T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
} as const;

const segments: FlightBookingListItem['segments'] = [
  {
    flightId: 'flight-1',
    cabinClass: 'ECONOMY',
    seats: 1,
    farePerPassengerCents: 45000,
    infantFareCents: 4500,
    baggageFeeCents: 3000,
    flight: bookingFlight,
  },
];

const passengers: FlightBookingListItem['passengers'] = [
  {
    fullName: 'Amina Example',
    dateOfBirth: '1990-05-21',
    passengerType: 'ADULT',
    extraBags: [{ weightKg: 20 }],
    baggageFeeCents: 3000,
  },
];

export const flightBookingListItem: FlightBookingListItem = {
  id: 'booking-1',
  group: 'UPCOMING',
  bookingReference: 'FLT-9F2C41A7B3D84E60',
  status: 'CONFIRMED',
  cabinClass: 'ECONOMY',
  flight: bookingFlight,
  segments,
  passengerCounts: { adults: 1, children: 0, infants: 0 },
  passengers,
  totalCents: 48000,
  currency: 'USD',
  createdAt: '2026-12-01T10:00:00.000Z',
};

export const flightBookingSummary: FlightBookingDetails = {
  id: flightBookingListItem.id,
  flight: bookingFlight,
  segments,
  cabinClass: 'ECONOMY',
  passengerCounts: flightBookingListItem.passengerCounts,
  passengers,
  baggageFeeCents: 3000,
  totalCents: 48000,
  currency: 'USD',
  status: 'CONFIRMED',
  holdExpiresAt: null,
  bookingReference: flightBookingListItem.bookingReference,
  refund: null,
};

export const flightBookingCancellationPreview: FlightBookingCancellation = {
  id: 'booking-1',
  status: 'CONFIRMED',
  cancelled: false,
  bookingReference: flightBookingListItem.bookingReference,
  currency: 'USD',
  totalCents: 48000,
  outboundFlightId: 'flight-1',
  outboundAirlineId: 'airline-1',
  outboundDepartureAt: bookingFlight.departureAt,
  daysBefore: 12.5,
  refundAmountCents: 24000,
  refundPercent: 50,
  appliedTier: { daysBeforeThreshold: 7, refundPercent: 50 },
  refund: null,
};

export const flightBookingCancellationResult: FlightBookingCancellation = {
  ...flightBookingCancellationPreview,
  status: 'CANCELLED',
  cancelled: true,
  refund: {
    id: 'refund-1',
    bookingType: 'FLIGHT',
    bookingId: 'booking-1',
    status: 'PENDING',
    amountCents: 24000,
    currency: 'USD',
    createdAt: '2026-12-01T10:00:00.000Z',
  },
};

export function flightBookingsPage(items: FlightBookingListItem[] = [flightBookingListItem]): FlightBookingsPage {
  return {
    items,
    page: 1,
    limit: 10,
    total: items.length,
    totalPages: items.length ? 1 : 0,
  };
}
