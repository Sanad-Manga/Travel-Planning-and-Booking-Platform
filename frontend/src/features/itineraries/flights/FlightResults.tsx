import type { FlightSearchPage } from '@/api/flights';
import type { Schema } from '@/api/types';
import { Pagination } from '@/components/Pagination';
import { FlightResultCard } from '@/features/flights/FlightResultCard';
import styles from './flightsTab.module.css';

export type ItineraryFlights = Schema<'ItineraryFlightsDto'>;
type Destination = ItineraryFlights['destinations'][number];

/** The pages of one airport: outbound and, for a round trip, return. */
function legsOf({ results }: Destination): Array<{ title: string; page: FlightSearchPage }> {
  return 'outbound' in results
    ? [
        { title: 'Outbound', page: results.outbound },
        { title: 'Return', page: results.return },
      ]
    : [{ title: 'Flights', page: results }];
}

function Leg({ title, page, passengers }: { title: string; page: FlightSearchPage; passengers: number }) {
  return (
    <div className={styles.leg}>
      <h4>{title}</h4>
      {page.items.length === 0 ? (
        <p className="field-hint">{page.total === 0 ? 'No flights found.' : 'No more flights on this page.'}</p>
      ) : (
        <ul className="flight-list">
          {page.items.map((flight) => (
            <li key={flight.id}>
              <FlightResultCard flight={flight} passengers={passengers} detailsHref={`/flights/${encodeURIComponent(flight.id)}?passengers=${passengers}`} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** ITN-26: one block per airport of the destination city. The pages of all blocks turn together. */
export function FlightResults({ data, passengers, page, onPageChange }: { data: ItineraryFlights; passengers: number; page: number; onPageChange: (page: number) => void }) {
  const totalPages = Math.max(...data.destinations.flatMap((destination) => legsOf(destination).map((leg) => leg.page.totalPages)), 0);
  return (
    <>
      {data.destinations.map((destination) => {
        const { iataCode, name } = destination.airport;
        const titleId = `flights-to-${iataCode}`;
        return (
          <section key={iataCode} aria-labelledby={titleId} className={styles.airport}>
            <h3 id={titleId}>
              {name} ({iataCode})
            </h3>
            {legsOf(destination).map((leg) => (
              <Leg key={leg.title} title={leg.title} page={leg.page} passengers={passengers} />
            ))}
          </section>
        );
      })}
      {totalPages > 1 ? <Pagination page={page} totalPages={totalPages} onPageChange={onPageChange} /> : null}
    </>
  );
}
