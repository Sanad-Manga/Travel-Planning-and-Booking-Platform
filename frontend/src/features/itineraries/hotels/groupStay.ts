import type { CityGroup } from '../api';

/** ITN-25: check-in is the date of the group's first day, check-out the day AFTER its last day. */
export function stayOf(group: CityGroup) {
  const checkOut = new Date(`${group.endDate}T00:00:00.000Z`);
  checkOut.setUTCDate(checkOut.getUTCDate() + 1);
  return { checkIn: group.startDate, checkOut: checkOut.toISOString().slice(0, 10), nights: group.dayCount };
}

/** The backend refuses a stay that began before today, comparing dates in UTC. */
export const hasStarted = (group: CityGroup, now = new Date()) => group.startDate < now.toISOString().slice(0, 10);

export interface Party {
  guests: string;
  rooms: string;
}

export const DEFAULT_PARTY: Party = { guests: '2', rooms: '1' };

const within = (value: string, max: number) => /^\d+$/.test(value.trim()) && Number(value) >= 1 && Number(value) <= max;

/** The same limits as the hotel search (HTL-11). */
export function validateParty({ guests, rooms }: Party): Partial<Party> {
  const errors: Partial<Party> = {};
  if (!within(guests, 100)) errors.guests = 'Enter a whole number from 1 to 100.';
  if (!within(rooms, 10)) errors.rooms = 'Enter a whole number from 1 to 10.';
  return errors;
}

/** The applied search in the address. `search` is null until the address holds a complete, valid one. */
export function parseHotelTab(params: Pick<URLSearchParams, 'get'>) {
  const raw = params.get('group') ?? '';
  const group = /^\d+$/.test(raw) ? Number(raw) : null;
  const guests = params.get('guests') ?? DEFAULT_PARTY.guests;
  const rooms = params.get('rooms') ?? DEFAULT_PARTY.rooms;
  const complete = group !== null && params.get('guests') !== null && Object.keys(validateParty({ guests, rooms })).length === 0;
  return { group, guests, rooms, search: complete ? { fromDayNumber: group, guests: Number(guests), rooms: Number(rooms) } : null };
}
