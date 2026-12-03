import type { FlightBookingListItem } from '@/api/flightBookings';
import { formatInZone } from '@/lib/formatInZone';
import { formatMoney } from '@/lib/formatMoney';
import { CABIN_LABELS } from '../searchParams';
import styles from './flight-bookings.module.css';

type BookingSegment = FlightBookingListItem['segments'][number];

export function FlightBookingItinerary({ segments, currency }: { segments: BookingSegment[]; currency: string }) {
  if (segments.length === 0) return <p className="field-hint">Flight details are unavailable.</p>;

  return (
    <ol className={styles.segmentList}>
      {segments.map((segment, index) => (
        <li className={styles.segment} key={`${segment.flightId}:${index}`}>
          <div className={styles.segmentHeading}>
            <h3>{index === 0 ? 'Outbound' : segments.length === 2 && index === 1 ? 'Return' : `Flight ${index + 1}`}</h3>
            <span>{segment.flight.flightNumber}</span>
          </div>
          <dl className="flight-times">
            <div>
              <dt>From</dt>
              <dd>
                <strong>{segment.flight.departureAirport}</strong>
                <time dateTime={segment.flight.departureAt}>
                  {formatInZone(segment.flight.departureAt, segment.flight.departureTimeZone, { showZone: true })}
                </time>
              </dd>
            </div>
            <div>
              <dt>To</dt>
              <dd>
                <strong>{segment.flight.arrivalAirport}</strong>
                <time dateTime={segment.flight.arrivalAt}>
                  {formatInZone(segment.flight.arrivalAt, segment.flight.arrivalTimeZone, { showZone: true })}
                </time>
              </dd>
            </div>
            <div>
              <dt>Cabin</dt>
              <dd>{CABIN_LABELS[segment.cabinClass]}</dd>
            </div>
            <div>
              <dt>Seats</dt>
              <dd>{segment.seats}</dd>
            </div>
          </dl>
          <p className={styles.segmentFare}>
            Adult/child fare {formatMoney(segment.farePerPassengerCents, currency)}
            {' · '}infant fare {formatMoney(segment.infantFareCents, currency)}
            {' · '}extra bags {formatMoney(segment.baggageFeeCents, currency)}
          </p>
        </li>
      ))}
    </ol>
  );
}
