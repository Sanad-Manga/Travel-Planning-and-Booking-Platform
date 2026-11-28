import type { Itinerary, ItineraryDay } from './api';

/**
 * ITN-07: what the confirmation dialog says before a day is deleted. The title already asks
 * "Delete day 3?"; this is the sentence or two under it.
 *
 * TODO(human): make the message say what THIS delete actually costs the traveller.
 */
export function dayDeletionMessage(day: ItineraryDay, itinerary: Itinerary): string {
  return `The day and everything planned on it will be removed from “${itinerary.title}”. This cannot be undone.`;
}
