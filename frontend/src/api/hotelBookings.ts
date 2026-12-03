import type { Schema } from './types';

export type HotelBooking = Schema<'HotelBookingSummaryDto'>;
export type HotelBookingDetails = Schema<'HotelBookingDetailsDto'>;
export type HotelBookingGroup = HotelBooking['group'];

export const hotelBookingsEndpoint = '/api/hotel-bookings';

export function hotelBookingDetailsKey(id: string): string {
  return `${hotelBookingsEndpoint}/${encodeURIComponent(id)}`;
}
