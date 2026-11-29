import { api } from '@/lib/api';
import { withQuery } from './types';
import type { BodyOf, QueryOf, ResponseOf, Schema } from './types';

export type HotelDetails = ResponseOf<'/api/hotels/{id}'>;
export type HotelDetailsQuery = QueryOf<'/api/hotels/{id}'>;
export type HotelReview = Schema<'HotelReviewItemDto'>;
export type HotelReviewsQuery = QueryOf<'/api/hotels/{id}/reviews'>;
export type HotelReviewsResponse = ResponseOf<'/api/hotels/{id}/reviews'>;
export type AvailableHotelRoom = Schema<'FreeRoomItemDto'>;
export type AvailableHotelRoomsQuery = QueryOf<'/api/hotels/{id}/rooms/available'>;
export type AvailableHotelRooms = ResponseOf<'/api/hotels/{id}/rooms/available'>;
export type CreateHotelBookingRequest = BodyOf<'/api/hotel-bookings', 'post'>;
export type HotelBooking = ResponseOf<'/api/hotel-bookings', 'post'>;

const hotelPath = (id: string) => `/api/hotels/${encodeURIComponent(id)}`;

export const hotelDetailsKey = (id: string, query?: HotelDetailsQuery) =>
  withQuery(hotelPath(id), query);

export const hotelReviewsKey = (id: string, query?: HotelReviewsQuery) =>
  withQuery(`${hotelPath(id)}/reviews`, query);

export const availableHotelRoomsKey = (id: string, query?: AvailableHotelRoomsQuery) =>
  withQuery(`${hotelPath(id)}/rooms/available`, query);

export function getHotelDetails(
  id: string,
  query?: HotelDetailsQuery,
  signal?: AbortSignal,
): Promise<HotelDetails> {
  return api<HotelDetails>(hotelDetailsKey(id, query), { signal });
}

export function getHotelReviews(
  id: string,
  query?: HotelReviewsQuery,
  signal?: AbortSignal,
): Promise<HotelReviewsResponse> {
  return api<HotelReviewsResponse>(hotelReviewsKey(id, query), { signal });
}

export function listAvailableHotelRooms(
  id: string,
  query: AvailableHotelRoomsQuery,
  signal?: AbortSignal,
): Promise<AvailableHotelRooms> {
  return api<AvailableHotelRooms>(availableHotelRoomsKey(id, query), { signal });
}

export function createHotelBooking(body: CreateHotelBookingRequest): Promise<HotelBooking> {
  return api<HotelBooking>('/api/hotel-bookings', { method: 'POST', body });
}
