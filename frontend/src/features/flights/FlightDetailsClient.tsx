'use client';

import Link from 'next/link';
import { flightDetailsKey, type FlightDetails } from '@/api/flights';
import { useApi } from '@/api/useApi';
import { Alert } from '@/components/Alert';
import { useAuth } from '@/components/AuthProvider';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { StatusBadge } from '@/components/StatusBadge';
import { toFriendlyError } from '@/lib/apiError';
import { describeTier } from '@/lib/cancellationTiers';
import { formatInZone } from '@/lib/formatInZone';
import { formatMoney } from '@/lib/formatMoney';
import { loginUrl } from '@/lib/returnTo';
import { baggageText, isBookable, seatsText, type FlightDetailsCabin } from './flightDetails';
import { CABIN_LABELS, formatDuration } from './searchParams';
import { buildBookingHref } from './selection';

export interface FlightDetailsClientProps {
  /** The flight in the address bar (`/flights/<id>`). */
  id: string;
  /** Carried from the search; the booking link needs it. Falls back to one traveller. */
  passengers?: number;
  /** Loaded on the server; when absent the client loads the same public endpoint. */
  initialFlight?: FlightDetails;
}

/**
 * FLT-17: one flight in full — airline, flight number, airports, airport-local times, duration, every
 * cabin with its fare, seats left and baggage allowance, and the airline's cancellation tiers. Each
 * cabin has a Book action that leads to the booking wizard; a guest is sent to sign in first and comes
 * back to the same booking link.
 */
export function FlightDetailsClient({ id, passengers = 1, initialFlight }: FlightDetailsClientProps) {
  const { user, loading: authLoading } = useAuth();
  const detail = useApi<FlightDetails>(
    flightDetailsKey(id),
    initialFlight ? { fallbackData: initialFlight, revalidateOnMount: false } : undefined,
  );
  const flight = detail.data;
  const friendly = detail.error ? toFriendlyError(detail.error) : null;
  const notFound = friendly?.status === 404;

  /**
   * FLT-17: a logged-in traveller goes straight to the wizard. While the session is still being checked
   * the wizard link is used (its own guard bounces a guest to login); once the answer is "guest", the
   * Book action signs in first and returns here, so nobody is sent to a protected page needlessly.
   */
  function bookHref(cabin: FlightDetailsCabin): string | null {
    if (!flight) return null;
    const target = buildBookingHref({ outboundId: flight.id, outboundCabin: cabin.cabinClass }, passengers);
    if (!target) return null;
    return !authLoading && !user ? loginUrl(target) : target;
  }

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Home', href: '/' },
          { label: 'Flights', href: '/flights' },
          { label: flight ? `${flight.airline.name} ${flight.flightNumber}` : 'Flight details' },
        ]}
      />
      <PageHeader
        title={flight ? `${flight.airline.name} ${flight.flightNumber}` : 'Flight details'}
        description={
          flight
            ? `${flight.departureAirport.iataCode} to ${flight.arrivalAirport.iataCode} · ${formatDuration(
                flight.departureAt,
                flight.arrivalAt,
              )}`
            : 'Airline, route, local times, cabins and the airline’s cancellation policy.'
        }
      />

      {!flight && detail.isLoading ? (
        <div className="flight-loading" aria-busy="true" aria-label="Flight details">
          <Skeleton lines={5} />
          <Skeleton lines={4} />
        </div>
      ) : null}

      {!flight && notFound ? (
        <EmptyState
          title="Flight not found"
          description="This flight may have been removed, or the link is wrong. Search again to find another flight."
          action={{ label: 'Search flights', href: '/flights' }}
        />
      ) : null}

      {!flight && friendly && !notFound ? (
        <Alert
          variant="error"
          title="We couldn’t load this flight"
          hint={friendly.hint}
          onRetry={friendly.retryable ? () => void detail.mutate() : undefined}
        >
          {friendly.message}
        </Alert>
      ) : null}

      {flight ? (
        <div className="flight-details">
          <Card title="Flight">
            <div className="flight-details-heading">
              <p className="flight-route" aria-label={`${flight.departureAirport.iataCode} to ${flight.arrivalAirport.iataCode}`}>
                <span>{flight.departureAirport.iataCode}</span>
                <span aria-hidden="true">&#8594;</span>
                <span>{flight.arrivalAirport.iataCode}</span>
              </p>
              <StatusBadge status={flight.status} />
            </div>

            <dl className="flight-times">
              <div>
                <dt>Departs</dt>
                <dd>
                  <time dateTime={flight.departureAt}>
                    {formatInZone(flight.departureAt, flight.departureAirport.timeZone, { showZone: true })}
                  </time>
                  <span className="flight-airport">
                    {flight.departureAirport.name} ({flight.departureAirport.iataCode})
                  </span>
                </dd>
              </div>
              <div>
                <dt>Arrives</dt>
                <dd>
                  <time dateTime={flight.arrivalAt}>
                    {formatInZone(flight.arrivalAt, flight.arrivalAirport.timeZone, { showZone: true })}
                  </time>
                  <span className="flight-airport">
                    {flight.arrivalAirport.name} ({flight.arrivalAirport.iataCode})
                  </span>
                </dd>
              </div>
              <div>
                <dt>Duration</dt>
                <dd>{formatDuration(flight.departureAt, flight.arrivalAt)}</dd>
              </div>
            </dl>

            {!isBookable(flight.status) ? (
              <p className="flight-step-hint">
                This flight is {flight.status.toLowerCase()} and can no longer be booked.
              </p>
            ) : null}
          </Card>

          <Card title="Cabins and fares">
            {flight.cabins.length === 0 ? (
              <p className="field-hint">This flight has no cabins on sale.</p>
            ) : (
              <ul className="flight-cabin-list">
                {flight.cabins.map((cabin) => {
                  const href = bookHref(cabin);
                  return (
                    <li key={cabin.cabinClass} className="flight-cabin flight-details-cabin">
                      <span className="flight-cabin-name">{CABIN_LABELS[cabin.cabinClass]}</span>
                      <span className="flight-cabin-price">
                        {formatMoney(cabin.priceCents, flight.currency)}{' '}
                        <span className="field-hint">per passenger</span>
                      </span>
                      <span className="flight-cabin-seats">{seatsText(cabin.availableSeats)}</span>
                      <span className="flight-details-baggage">
                        <span className="field-hint">Baggage:</span> {baggageText(cabin.baggageAllowance)}
                      </span>
                      {passengers > 1 ? (
                        <span className="flight-cabin-total">
                          {formatMoney(cabin.priceCents * passengers, flight.currency)} for {passengers} passengers
                        </span>
                      ) : null}
                      {isBookable(flight.status) && cabin.availableSeats > 0 && cabin.availableSeats < passengers ? (
                        <p className="flight-step-hint">
                          Only {seatsText(cabin.availableSeats).toLowerCase()} for {passengers} passengers.
                        </p>
                      ) : null}
                      {href && isBookable(flight.status) && cabin.availableSeats >= passengers ? (
                        <Link
                          className="btn btn-primary flight-details-book"
                          href={href}
                          aria-label={`Book ${CABIN_LABELS[cabin.cabinClass]} on ${flight.flightNumber}`}
                        >
                          Book
                        </Link>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          <Card title="Cancellation policy">
            {flight.cancellationPolicy.cancellationTiers.length === 0 ? (
              <p>This airline does not refund cancellations.</p>
            ) : (
              <ul className="flight-policy-list">
                {flight.cancellationPolicy.cancellationTiers.map((tier) => (
                  <li key={tier.daysBeforeThreshold}>{describeTier(tier, 'departure')}</li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      ) : null}
    </>
  );
}
