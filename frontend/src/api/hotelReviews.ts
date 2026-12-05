import { api } from '@/lib/api';
import type { HotelBookingDetails } from './hotelBookings';
import type { BodyOf, Schema } from './types';

/** HTL-23: the traveller's review of a completed stay. One review per reservation; only its author edits or deletes it. */

export type HotelReview = Schema<'HotelReviewItemDto'>;
export type CreateHotelReviewBody = BodyOf<'/api/hotel-bookings/{id}/review', 'post'>;
export type UpdateHotelReviewBody = BodyOf<'/api/reviews/{id}', 'patch'>;

/** Backend limit (HOTEL_REVIEW_MAX_LENGTH); the contract's "review max 1000 chars". */
export const HOTEL_REVIEW_MAX_LENGTH = 1000;

/** The traveller's own review as GET /api/hotel-bookings/:id returns it (`review`, null when there is none). */
export type StayReview = Schema<'HotelBookingReviewDto'>;

/** The reservation's review, so the page can show, edit or delete it after a reload too. */
export function reviewOfBooking(booking: HotelBookingDetails): StayReview | null {
  return booking.review ?? null;
}

export function createHotelReview(bookingId: string, body: CreateHotelReviewBody): Promise<HotelReview> {
  return api<HotelReview>(`/api/hotel-bookings/${encodeURIComponent(bookingId)}/review`, { method: 'POST', body });
}

export function updateHotelReview(reviewId: string, body: UpdateHotelReviewBody): Promise<HotelReview> {
  return api<HotelReview>(`/api/reviews/${encodeURIComponent(reviewId)}`, { method: 'PATCH', body });
}

export function deleteHotelReview(reviewId: string): Promise<void> {
  return api<void>(`/api/reviews/${encodeURIComponent(reviewId)}`, { method: 'DELETE' });
}
