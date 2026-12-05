import { api } from '@/lib/api';
import { withQuery } from './types';
import type { BodyOf, QueryOf, ResponseOf, Schema } from './types';

/**
 * HTL-11 / HTL-12: typed access to the public hotel search.
 *
 * The endpoint is paginated and the search form keeps every filter in the URL, so the page reads it
 * through `usePaginated` rather than calling this function in render. The function is still exported
 * here so the module follows the one-file-per-backend-module convention in `referenceData.ts`.
 */
export type HotelSearchQuery = QueryOf<'/api/hotels/search'>;
/** The query without pagination: what the form owns and the URL carries. */
export type HotelSearchFilters = Omit<HotelSearchQuery, 'page' | 'limit'>;
export type HotelSearchItem = Schema<'HotelSearchItemDto'>;
export type HotelSearchPage = ResponseOf<'/api/hotels/search'>;
export type HotelProfile = ResponseOf<'/api/hotels/{id}'>;
export type HotelProfileUpdate = BodyOf<'/api/hotels/{id}', 'patch'>;
export type HotelProfileUpdateResponse = ResponseOf<'/api/hotels/{id}', 'patch'>;

/** The SWR cache key for the search (without `page`/`limit`; `usePaginated` adds those). */
export const hotelSearchKey = (query: HotelSearchQuery) => withQuery('/api/hotels/search', query);
export const hotelProfileKey = (id: string) => `/api/hotels/${encodeURIComponent(id)}`;

export function searchHotels(query: HotelSearchQuery, signal?: AbortSignal): Promise<HotelSearchPage> {
  return api<HotelSearchPage>(hotelSearchKey(query), { signal });
}

export type HotelDetails = ResponseOf<'/api/hotels/{id}'>;
export type HotelDetailsQuery = QueryOf<'/api/hotels/{id}'>;
export type HotelReview = Schema<'HotelReviewItemDto'>;
export type HotelReviewsQuery = QueryOf<'/api/hotels/{id}/reviews'>;
export type HotelReviewsResponse = ResponseOf<'/api/hotels/{id}/reviews'>;
export type ReplyToHotelReviewRequest = BodyOf<'/api/reviews/{id}/reply', 'post'>;
export type AvailableHotelRoom = Schema<'FreeRoomItemDto'>;
export type AvailableHotelRoomsQuery = QueryOf<'/api/hotels/{id}/rooms/available'>;
export type AvailableHotelRooms = ResponseOf<'/api/hotels/{id}/rooms/available'>;
export type HotelReservationsQuery = QueryOf<'/api/hotels/{id}/reservations'>;
export type HotelReservation = Schema<'HotelReservationRowDto'>;
export type HotelReservationsPage = ResponseOf<'/api/hotels/{id}/reservations'>;
export type HotelRoomStatusQuery = QueryOf<'/api/hotels/{id}/availability'>;
export type HotelRoomStatusItem = Schema<'RoomStatusItemDto'>;
export type HotelRoomStatusDay = Schema<'RoomDayStatusDto'>;
export type HotelRoomStatusPage = ResponseOf<'/api/hotels/{id}/availability'>;
export type CreateHotelBookingRequest = BodyOf<'/api/hotel-bookings', 'post'>;
export type HotelBooking = ResponseOf<'/api/hotel-bookings', 'post'>;

const hotelPath = (id: string) => `/api/hotels/${encodeURIComponent(id)}`;

export const hotelRoomStatusEndpoint = (id: string) => `${hotelPath(id)}/availability`;
export const hotelRoomStatusKey = (id: string, query: HotelRoomStatusQuery) =>
  withQuery(hotelRoomStatusEndpoint(id), query);

export const hotelDetailsKey = (id: string, query?: HotelDetailsQuery) =>
  withQuery(hotelPath(id), query);

export const hotelReviewsKey = (id: string, query?: HotelReviewsQuery) =>
  withQuery(`${hotelPath(id)}/reviews`, query);

export const availableHotelRoomsKey = (id: string, query?: AvailableHotelRoomsQuery) =>
  withQuery(`${hotelPath(id)}/rooms/available`, query);

export const hotelReservationsEndpoint = (id: string) => `${hotelPath(id)}/reservations`;

export const hotelReservationsKey = (id: string, query?: HotelReservationsQuery) =>
  withQuery(hotelReservationsEndpoint(id), query);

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

export function replyToHotelReview(
  reviewId: string,
  body: ReplyToHotelReviewRequest,
): Promise<HotelReview> {
  return api<HotelReview>(`/api/reviews/${encodeURIComponent(reviewId)}/reply`, {
    method: 'POST',
    body,
  });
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

export function getHotelProfile(id: string, signal?: AbortSignal): Promise<HotelProfile> {
  return api<HotelProfile>(hotelProfileKey(id), { signal });
}

export function updateHotelProfile(id: string, profile: HotelProfileUpdate, signal?: AbortSignal): Promise<HotelProfileUpdateResponse> {
  return api<HotelProfileUpdateResponse>(hotelProfileKey(id), { method: 'PATCH', body: profile, signal });
}

export type HotelPoliciesUpdate = BodyOf<'/api/hotels/{id}/policies', 'put'>;
export type HotelPolicies = ResponseOf<'/api/hotels/{id}/policies', 'put'>;

/** HTL-09 / HTL-10: send any subset of the times and tiers; a field not sent keeps its stored value. */
export function updateHotelPolicies(id: string, policies: HotelPoliciesUpdate, signal?: AbortSignal): Promise<HotelPolicies> {
  return api<HotelPolicies>(`${hotelPath(id)}/policies`, { method: 'PUT', body: policies, signal });
}

export type CreateHotelBody = BodyOf<'/api/hotels', 'post'>;

export function createHotel(body: CreateHotelBody): Promise<ResponseOf<'/api/hotels', 'post'>> {
  return api('/api/hotels', { method: 'POST', body });
}
