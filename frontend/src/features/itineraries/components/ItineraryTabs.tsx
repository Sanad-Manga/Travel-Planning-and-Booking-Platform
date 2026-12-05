import Link from 'next/link';

export type ItinerarySection = 'days' | 'hotels' | 'flights' | 'budget';

/** The tabs of one itinerary. Another tab is one more row in this list. */
const SECTIONS: ReadonlyArray<{ id: ItinerarySection; label: string; suffix: string }> = [
  { id: 'days', label: 'Days', suffix: '' },
  { id: 'hotels', label: 'Hotels', suffix: '/hotels' },
  { id: 'flights', label: 'Flights', suffix: '/flights' },
  { id: 'budget', label: 'Budget', suffix: '/budget' },
];

/** Each tab is its own page, so these are links (with `aria-current`), not ARIA tabs. */
export function ItineraryTabs({ id, current }: { id: string; current: ItinerarySection }) {
  return (
    <nav className="itinerary-tabs" aria-label="Itinerary sections">
      {SECTIONS.map((section) => (
        <Link key={section.id} className="btn btn-sm" href={`/itineraries/${id}${section.suffix}`} aria-current={section.id === current ? 'page' : undefined}>
          {section.label}
        </Link>
      ))}
    </nav>
  );
}
