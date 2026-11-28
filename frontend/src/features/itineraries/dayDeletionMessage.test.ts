import { describe, expect, it } from 'vitest';
import type { Itinerary, ItineraryDay } from './api';
import { dayDeletionMessage } from './dayDeletionMessage';
import { dayOf, tripWith } from './testing';

const trip = () => tripWith([dayOf('d1', 'cairo'), dayOf('d2', 'cairo'), dayOf('d3', 'dubai')]) as unknown as Itinerary;

/** The trip with day 2 filled in: notes, two activities, and one cost entry (plus one on another day). */
function busyTrip(): Itinerary {
  const itinerary = trip();
  itinerary.days[1] = { ...itinerary.days[1], notes: 'Pyramids', activities: [{ id: 'a1' }, { id: 'a2' }] as unknown as ItineraryDay['activities'] };
  itinerary.budgets = [{ id: 'b1', dayId: 'd2' }, { id: 'b2', dayId: 'd1' }] as unknown as Itinerary['budgets'];
  return itinerary;
}

describe('dayDeletionMessage (ITN-07)', () => {
  it('for a middle day with content, says what is removed, that later days move, and that it is permanent', () => {
    const itinerary = busyTrip();
    expect(dayDeletionMessage(itinerary.days[1], itinerary)).toBe(
      'This also removes its notes, activities (2), cost entries (1). Later days move up and get earlier dates. This cannot be undone.',
    );
  });

  it('counts budget entries and transport costs of that day together', () => {
    const itinerary = busyTrip();
    itinerary.transportCosts = [{ id: 't1', dayId: 'd2' }] as unknown as Itinerary['transportCosts'];
    expect(dayDeletionMessage(itinerary.days[1], itinerary)).toContain('cost entries (2)');
  });

  it('for an empty last day, keeps it short and says nothing about later days', () => {
    const itinerary = trip();
    expect(dayDeletionMessage(itinerary.days[2], itinerary)).toBe('No notes, activities or costs on this day. This cannot be undone.');
  });

  it('names only what the day really has', () => {
    const itinerary = trip();
    itinerary.days[2] = { ...itinerary.days[2], notes: 'Old town' };
    expect(dayDeletionMessage(itinerary.days[2], itinerary)).toBe('This also removes its notes. This cannot be undone.');
  });
});
