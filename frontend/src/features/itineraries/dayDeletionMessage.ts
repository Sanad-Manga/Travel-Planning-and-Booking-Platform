import type { Itinerary, ItineraryDay } from './api';

/**
 * ITN-07: the text under "Delete day N?": what is removed with the day, what shifts, and that it is
 * permanent. Only what applies is mentioned. Links from the day to bookings are not part of the
 * itinerary response, so they are not listed.
 */
export function dayDeletionMessage(day: ItineraryDay, itinerary: Itinerary): string {
  // Budget entries and transport costs live on the itinerary and point to their day by id.
  const costs = [...itinerary.budgets, ...itinerary.transportCosts].filter((entry) => entry.dayId === day.id).length;

  const removed: string[] = [];
  if (day.notes) removed.push('its notes');
  if (day.activities.length > 0) removed.push(`activities (${day.activities.length})`);
  if (costs > 0) removed.push(`cost entries (${costs})`);

  const sentences = [removed.length > 0 ? `This also removes ${removed.join(', ')}.` : 'No notes, activities or costs on this day.'];
  if (day.dayNumber < itinerary.days.length) sentences.push('Later days move up and get earlier dates.');
  sentences.push('This cannot be undone.');
  return sentences.join(' ');
}
