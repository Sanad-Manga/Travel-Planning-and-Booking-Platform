import { api } from '@/lib/api';
import type { BodyOf, Schema } from './types';

/** Room endpoints for the hotel moderator (HTL-03, HTL-04, HTL-05, HTL-06). Own hotel only; the backend checks it. */

export type Room = Schema<'RoomResponseDto'>;
export type RoomDetails = Schema<'RoomDetailsResponseDto'>;
export type AvailabilityRange = Schema<'AvailabilityResponseDto'>;
export type BlockedRange = Schema<'BlockedRangeResponseDto'>;
export type CreateRoomBody = BodyOf<'/api/hotels/{id}/rooms', 'post'>;
export type UpdateRoomBody = BodyOf<'/api/hotels/{id}/rooms/{roomId}', 'patch'>;
export type DateRange = { startDate: string; endDate: string };

/** Backend limits (backend/src/hotels/hotels.constants.ts). */
export const ROOM_NAME_MAX_LENGTH = 50;
export const ROOM_TYPE_MAX_LENGTH = 50;
export const ROOM_MAX_BEDS = 20;
export const ROOM_MAX_OCCUPANCY = 50;
export const ROOM_MAX_PRICE_CENTS = 10_000_000;

const id = encodeURIComponent;

/** The rooms of a hotel (paged with `usePaginated`). */
export const roomsPath = (hotelId: string) => `/api/hotels/${id(hotelId)}/rooms`;
/** One room with its availability ranges and blocks: also its SWR key. */
export const roomKey = (hotelId: string, roomId: string) => `${roomsPath(hotelId)}/${id(roomId)}`;
const availabilityPath = (hotelId: string, roomId: string) => `${roomKey(hotelId, roomId)}/availability`;

/** Site link to the room page. */
export const roomHref = (roomId: string) => `/hotel/rooms/${id(roomId)}`;

export function createRoom(hotelId: string, body: CreateRoomBody): Promise<Room> {
  return api<Room>(roomsPath(hotelId), { method: 'POST', body });
}

export function updateRoom(hotelId: string, roomId: string, body: UpdateRoomBody): Promise<Room> {
  return api<Room>(roomKey(hotelId, roomId), { method: 'PATCH', body });
}

/** 204, or 409 when the room was ever reserved: then it can only be taken off sale. */
export function deleteRoom(hotelId: string, roomId: string): Promise<void> {
  return api<void>(roomKey(hotelId, roomId), { method: 'DELETE' });
}

/** HTL-04: a new bookable range [startDate, endDate). 409 if it overlaps another range. */
export function addAvailability(hotelId: string, roomId: string, range: DateRange): Promise<AvailabilityRange> {
  return api<AvailabilityRange>(availabilityPath(hotelId, roomId), { method: 'POST', body: range });
}

/** HTL-05: change one range. Nights that stop being bookable must have no confirmed reservation (else 409). */
export function changeAvailability(hotelId: string, roomId: string, rangeId: string, range: DateRange): Promise<AvailabilityRange> {
  return api<AvailabilityRange>(availabilityPath(hotelId, roomId), { method: 'PATCH', body: { rangeId, ...range } });
}

/** HTL-06: block [startDate, endDate). 409 if a reservation, an unexpired hold or another block overlaps it. */
export function blockDates(hotelId: string, roomId: string, block: DateRange): Promise<BlockedRange> {
  return api<BlockedRange>(availabilityPath(hotelId, roomId), { method: 'PATCH', body: { block } });
}

/** HTL-06: take the room off sale (false) or back on sale (true). 409 while a reservation has not ended. */
export function setRoomOnSale(hotelId: string, roomId: string, isActive: boolean): Promise<Room> {
  return api<Room>(availabilityPath(hotelId, roomId), { method: 'PATCH', body: { isActive } });
}
