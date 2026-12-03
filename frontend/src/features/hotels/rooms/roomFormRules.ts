import { z } from 'zod';
import {
  ROOM_MAX_BEDS, ROOM_MAX_OCCUPANCY, ROOM_MAX_PRICE_CENTS, ROOM_NAME_MAX_LENGTH, ROOM_TYPE_MAX_LENGTH,
  type CreateRoomBody, type Room,
} from '@/api/rooms';

/**
 * A price typed as money ("85", "85.5", "85.50") as integer cents, or null when it is not a valid amount.
 * Done on the digits, not with floats, so "0.29" is exactly 29 cents (0.29 * 100 is 28.999… in floating point).
 */
export function priceToCents(text: string): number | null {
  const match = /^(\d{1,9})(?:[.,](\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
}

export function centsToPrice(cents: number): string {
  return `${Math.floor(cents / 100)}.${String(cents % 100).padStart(2, '0')}`;
}

const wholeNumber = (label: string, max: number) =>
  z.string().trim()
    .regex(/^\d+$/, `Enter ${label} as a whole number.`)
    .refine((value) => Number(value) >= 1, `${label[0].toUpperCase()}${label.slice(1)} must be at least 1.`)
    .refine((value) => Number(value) <= max, `Use at most ${max}.`);

/**
 * HTL-03 / HTL-05: the same rules as the backend's CreateRoomDto and UpdateRoomDto. The backend checks them again,
 * and it alone checks that the name is unique within the hotel (409).
 */
export const roomFormSchema = z.object({
  name: z.string().trim().min(1, 'Enter a room number or name.').max(ROOM_NAME_MAX_LENGTH, `Use at most ${ROOM_NAME_MAX_LENGTH} characters.`),
  type: z.string().trim().min(1, 'Enter a room type, e.g. Double.').max(ROOM_TYPE_MAX_LENGTH, `Use at most ${ROOM_TYPE_MAX_LENGTH} characters.`),
  beds: wholeNumber('the number of beds', ROOM_MAX_BEDS),
  maxOccupancy: wholeNumber('the maximum number of guests', ROOM_MAX_OCCUPANCY),
  price: z.string().trim()
    .refine((value) => priceToCents(value) !== null, 'Enter a price like 85 or 85.50.')
    .refine((value) => (priceToCents(value) ?? 0) > 0, 'The price must be more than 0.')
    .refine((value) => (priceToCents(value) ?? 0) <= ROOM_MAX_PRICE_CENTS, `Use at most ${centsToPrice(ROOM_MAX_PRICE_CENTS)}.`),
});

export type RoomFormValues = z.infer<typeof roomFormSchema>;

export const EMPTY_ROOM: RoomFormValues = { name: '', type: '', beds: '1', maxOccupancy: '2', price: '' };

export function roomToForm(room: Room): RoomFormValues {
  return {
    name: room.name, type: room.type, beds: String(room.beds), maxOccupancy: String(room.maxOccupancy),
    price: centsToPrice(room.pricePerNightCents),
  };
}

export function formToRoom(values: RoomFormValues): CreateRoomBody {
  return {
    name: values.name.trim(), type: values.type.trim(), beds: Number(values.beds), maxOccupancy: Number(values.maxOccupancy),
    pricePerNightCents: priceToCents(values.price) ?? 0,
  };
}

/** A real calendar date written YYYY-MM-DD ("2027-02-30" is not one). */
export function isCalendarDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().startsWith(value);
}

/** A date range [startDate, endDate): the end day is the check-out day, not a night of the range. */
export const dateRangeSchema = z.object({
  startDate: z.string().refine(isCalendarDate, 'Choose a start date.'),
  endDate: z.string().refine(isCalendarDate, 'Choose an end date.'),
}).refine((range) => !isCalendarDate(range.startDate) || !isCalendarDate(range.endDate) || range.endDate > range.startDate, {
  path: ['endDate'], message: 'The end date must be after the start date.',
});

export type DateRangeValues = z.infer<typeof dateRangeSchema>;
