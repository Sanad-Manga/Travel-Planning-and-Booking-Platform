import { api } from '@/lib/api';
import type { Schema } from './types';

export type HotelBooking = Schema<'HotelBookingSummaryDto'>;
export type HotelBookingDetails = Schema<'HotelBookingDetailsDto'>;
export type HotelBookingGroup = HotelBooking['group'];
export type HotelCancellationPreview = Schema<'HotelCancellationPreviewDto'>;
export type HotelCancellationResult = Schema<'HotelCancellationResultDto'>;

export const hotelBookingsEndpoint = '/api/hotel-bookings';

export function hotelBookingDetailsKey(id: string): string {
  return `${hotelBookingsEndpoint}/${encodeURIComponent(id)}`;
}

export function hotelBookingCancellationPreviewKey(id: string): string {
  return `${hotelBookingDetailsKey(id)}/cancel-preview`;
}

export function cancelHotelBooking(id: string, expectedRefundAmountCents?: number): Promise<HotelCancellationResult> {
  return api<HotelCancellationResult>(`${hotelBookingDetailsKey(id)}/cancel`, {
    method: 'POST',
    ...(expectedRefundAmountCents === undefined ? {} : { body: { expectedRefundAmountCents } }),
  });
}
