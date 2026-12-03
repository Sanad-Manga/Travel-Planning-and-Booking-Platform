import Link from 'next/link';
import type { FlightCabinClass, FlightCabinOption, FlightSearchItem } from '@/api/flights';
import { formatInZone } from '@/lib/formatInZone';
import { formatMoney } from '@/lib/formatMoney';
import { CABIN_LABELS, formatDuration } from './searchParams';

export interface FlightResultCardProps {
  flight: FlightSearchItem;
  /** How many travellers need a seat; used for the cabin total. */
  passengers: number;
  /** FLT-12: the cabin already chosen on this flight, shown as selected. */
  selectedCabin?: FlightCabinClass;
  /** FLT-12: when given, each cabin gets a Select button that chooses this flight and cabin. */
  onSelectCabin?: (cabin: FlightCabinOption) => void;
  /** FLT-17: the public details page for this flight (with the party size), when it should be linked. */
  detailsHref?: string;
}

/**
 * FLT-11: one flight with its two airport-local times, its duration and the cabins that still have
 * enough seats. FLT-15: the price is the cabin fare formatted by the shared money helper.
 * FLT-12: a selectable card lets the traveller pick the outbound and then the return leg.
 * FLT-17: each card links to the flight's own page with the baggage and cancellation details.
 */
export function FlightResultCard({ flight, passengers, selectedCabin, onSelectCabin, detailsHref }: FlightResultCardProps) {
  return (
    <article className="flight-card" aria-label={`${flight.airline.name} flight ${flight.flightNumber}`}>
      <header className="flight-card-header">
        <div>
          <p className="flight-airline">{flight.airline.name}</p>
          <p className="flight-number">{flight.flightNumber}</p>
        </div>
        <p className="flight-route" aria-label={`${flight.departureAirport} to ${flight.arrivalAirport}`}>
          <span>{flight.departureAirport}</span>
          <span aria-hidden="true">&#8594;</span>
          <span>{flight.arrivalAirport}</span>
        </p>
      </header>

      <dl className="flight-times">
        <div>
          <dt>Departs</dt>
          <dd>
            <time dateTime={flight.departureAt}>{formatInZone(flight.departureAt, flight.departureTimeZone, { showZone: true })}</time>
            <span className="flight-airport">{flight.departureAirport}</span>
          </dd>
        </div>
        <div>
          <dt>Arrives</dt>
          <dd>
            <time dateTime={flight.arrivalAt}>{formatInZone(flight.arrivalAt, flight.arrivalTimeZone, { showZone: true })}</time>
            <span className="flight-airport">{flight.arrivalAirport}</span>
          </dd>
        </div>
        <div>
          <dt>Duration</dt>
          <dd>{formatDuration(flight.departureAt, flight.arrivalAt)}</dd>
        </div>
      </dl>

      <div className="flight-cabins">
        <p className="flight-cabins-legend">Cabin and fare</p>
        {flight.cabins.length === 0 ? (
          <p className="field-hint">No cabin has enough seats for this search.</p>
        ) : (
          <ul className="flight-cabin-list">
            {flight.cabins.map((cabin) => (
              <CabinRow
                key={cabin.cabinClass}
                cabin={cabin}
                currency={flight.currency}
                passengers={passengers}
                flightNumber={flight.flightNumber}
                selected={cabin.cabinClass === selectedCabin}
                onSelect={onSelectCabin}
              />
            ))}
          </ul>
        )}
      </div>

      {detailsHref ? (
        <p className="flight-card-footer">
          <Link
            className="flight-details-link"
            href={detailsHref}
            aria-label={`View details of ${flight.airline.name} flight ${flight.flightNumber}`}
          >
            View flight details
          </Link>
        </p>
      ) : null}
    </article>
  );
}

function CabinRow({
  cabin,
  currency,
  passengers,
  flightNumber,
  selected,
  onSelect,
}: {
  cabin: FlightCabinOption;
  currency: string;
  passengers: number;
  flightNumber: string;
  selected: boolean;
  onSelect?: (cabin: FlightCabinOption) => void;
}) {
  return (
    <li className={`flight-cabin${selected ? ' flight-cabin-selected' : ''}`}>
      <span className="flight-cabin-name">{CABIN_LABELS[cabin.cabinClass]}</span>
      <span className="flight-cabin-price">
        {formatMoney(cabin.priceCents, currency)} <span className="field-hint">per passenger</span>
      </span>
      <span className="flight-cabin-seats">{cabin.availableSeats} seats left</span>
      <span className="flight-cabin-total">
        {formatMoney(cabin.priceCents * passengers, currency)} for {passengers} {passengers === 1 ? 'passenger' : 'passengers'}
      </span>
      {onSelect ? (
        <button
          type="button"
          className="btn btn-sm flight-cabin-select"
          aria-pressed={selected}
          aria-label={`${CABIN_LABELS[cabin.cabinClass]} fare on ${flightNumber}`}
          onClick={() => onSelect(cabin)}
        >
          {selected ? 'Selected' : 'Select'}
        </button>
      ) : null}
    </li>
  );
}
