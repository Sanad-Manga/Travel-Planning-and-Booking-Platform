'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import {
  flightDetailsKey,
  flightSearchKey,
  isRoundTripResponse,
  type FlightCabinClass,
  type FlightCabinOption,
  type FlightDetails,
  type FlightSearchItem,
  type FlightSearchPage,
  type FlightSearchQuery,
  type FlightSearchResponse,
} from '@/api/flights';
import { useApi } from '@/api/useApi';
import { Alert } from '@/components/Alert';
import { EmptyState } from '@/components/EmptyState';
import { emptyMessages } from '@/components/emptyMessages';
import { Pagination } from '@/components/Pagination';
import { Skeleton } from '@/components/Skeleton';
import { Spinner } from '@/components/Spinner';
import { toFriendlyError } from '@/lib/apiError';
import { formatInZone } from '@/lib/formatInZone';
import { formatMoney } from '@/lib/formatMoney';
import { FlightResultCard } from './FlightResultCard';
import { ResultsFilters } from './ResultsFilters';
import { SearchForm } from './SearchForm';
import {
  buildBookingHref,
  cabinOf,
  departsAfter,
  summaryFromDetails,
  summaryFromSearchItem,
  tripTotalCents,
  type FlightSummary,
  type FlightSummaryCabin,
} from './selection';
import {
  CABIN_LABELS,
  EMPTY_SELECTION,
  PAGE_SIZE,
  formFromQuery,
  isSelectionComplete,
  searchValuesToQuery,
  type FlightSelection,
  type SearchFormValues,
} from './searchParams';

export interface FlightSearchPanelProps {
  /** The search in the address bar, or null on `/flights` before the first search. */
  query: FlightSearchQuery | null;
  /**
   * Writes the next search, filter change or page change. `resetSelection` is set for a brand new
   * search (a different route or dates), because the legs chosen for the old search no longer apply.
   */
  onQueryChange: (query: FlightSearchQuery, options?: { resetSelection?: boolean }) => void;
  /** FLT-12: the legs already chosen. Kept in the URL by `FlightSearch`. */
  selection?: FlightSelection;
  /** FLT-12: writes a chosen leg. Omit both selection props for a read-only results list. */
  onSelectionChange?: (selection: FlightSelection) => void;
}

/**
 * FLT-11 / FLT-12 / FLT-15: the whole flight-search screen without depending on the router, so the
 * itinerary flights tab can reuse it with its own state. The page wraps it with the URL-synced
 * `FlightSearch`, which keeps every search and both chosen legs shareable and reachable with Back.
 *
 * FLT-12: for a round trip the traveller picks an outbound cabin first; only then are return options
 * shown, and they start from the chosen outbound (a return that leaves before it lands is hidden).
 */
export function FlightSearchPanel({
  query,
  onQueryChange,
  selection = EMPTY_SELECTION,
  onSelectionChange,
}: FlightSearchPanelProps) {
  const key = query ? flightSearchKey(query) : null;
  const { data, error, isLoading, mutate } = useApi<FlightSearchResponse>(key);

  const form = useMemo(() => formFromQuery(query), [query]);
  const formKey = [
    form.departureAirport,
    form.arrivalAirport,
    form.departureDate,
    form.returnDate,
    form.passengers,
    form.cabinClass,
  ].join('|');

  function search(values: SearchFormValues) {
    onQueryChange(searchValuesToQuery(values), { resetSelection: true });
  }

  return (
    <div className="flight-search">
      <section className="card flight-search-card" aria-labelledby="flight-search-heading">
        <h2 id="flight-search-heading" className="card-title">
          Search flights
        </h2>
        <SearchForm key={formKey} initial={form} onSearch={search} />
      </section>

      {!query ? (
        <section className="card flight-intro" aria-labelledby="flight-intro-heading">
          <h2 id="flight-intro-heading" className="card-title">
            Compare flights in one place
          </h2>
          <p>
            Choose where you are flying from and to, then pick a date. Add a return date for a round trip, or leave it empty
            for a one-way flight.
          </p>
          <p className="field-hint">Times are shown in each airport&apos;s own time zone and fares are per passenger.</p>
        </section>
      ) : error ? (
        <FlightResultsError error={error} onRetry={() => void mutate()} />
      ) : isLoading ? (
        <FlightResultsLoading />
      ) : data ? (
        <FlightResults
          query={query}
          data={data}
          selection={selection}
          onSelectionChange={onSelectionChange}
          onQueryChange={onQueryChange}
        />
      ) : null}
    </div>
  );
}

function FlightResults({
  query,
  data,
  selection,
  onSelectionChange,
  onQueryChange,
}: {
  query: FlightSearchQuery;
  data: FlightSearchResponse;
  selection: FlightSelection;
  onSelectionChange?: (selection: FlightSelection) => void;
  onQueryChange: (query: FlightSearchQuery) => void;
}) {
  const roundTrip = isRoundTripResponse(data);
  const outbound = roundTrip ? data.outbound : data;
  const inbound = roundTrip ? data.return : null;
  const totalPages = roundTrip ? Math.max(data.outbound.totalPages, data.return.totalPages) : outbound.totalPages;
  const empty = outbound.items.length === 0 && (!inbound || inbound.items.length === 0);
  /** The two-step flow is only for a round trip opened from the URL-aware page (not the read-only reuse). */
  const selectable = roundTrip && Boolean(onSelectionChange);

  const outboundOnPage = outbound.items.find((flight) => flight.id === selection.outboundId);
  const outboundLeg = useChosenLeg(selection.outboundId, outboundOnPage);
  const returnOnPage = inbound?.items.find((flight) => flight.id === selection.returnId);
  const returnLeg = useChosenLeg(selection.returnId, returnOnPage);

  const outboundCabin = cabinOf(outboundLeg.summary, selection.outboundCabin);
  const returnCabin = cabinOf(returnLeg.summary, selection.returnCabin);

  /** Return search starts from the chosen outbound: no option may leave before it lands. */
  const returnPage = inbound
    ? {
        ...inbound,
        items: inbound.items.filter(
          (flight) => !outboundLeg.summary || departsAfter(outboundLeg.summary.arrivalAt, flight.departureAt),
        ),
      }
    : null;
  const hiddenReturns = inbound ? inbound.items.length - (returnPage?.items.length ?? 0) : 0;

  const bookingHref = isSelectionComplete(selection, roundTrip) ? buildBookingHref(selection, query.passengers) : null;

  return (
    <section className="flight-results" aria-labelledby="flight-results-heading">
      <div className="flight-results-header">
        <div>
          <h2 id="flight-results-heading" className="flight-results-title">
            {query.departureAirport} <span aria-hidden="true">&#8594;</span> {query.arrivalAirport}
          </h2>
          <p className="flight-results-summary">
            {formatDate(query.departureDate)}
            {query.returnDate ? ` – ${formatDate(query.returnDate)}` : ''} · {query.passengers}{' '}
            {query.passengers === 1 ? 'passenger' : 'passengers'} · {roundTrip ? 'Round trip' : 'One way'}
          </p>
        </div>
        <p className="flight-results-count" aria-live="polite">
          {roundTrip
            ? `${outbound.total} outbound · ${data.return.total} return`
            : `${outbound.total} ${outbound.total === 1 ? 'flight' : 'flights'}`}
        </p>
      </div>

      <ResultsFilters
        key={`${query.minPrice ?? ''}-${query.maxPrice ?? ''}-${query.sort}-${query.order}`}
        query={query}
        onApply={onQueryChange}
      />

      {empty ? (
        <EmptyState {...emptyMessages.flightSearch} />
      ) : (
        <>
          {!roundTrip ? (
            <FlightSection title="Flights" page={outbound} passengers={query.passengers} />
          ) : selectable ? (
            <RoundTripSelection
              query={query}
              outbound={outbound}
              inbound={inbound!}
              selection={selection}
              outboundLeg={outboundLeg}
              outboundCabin={outboundCabin}
              returnPage={returnPage!}
              hiddenReturns={hiddenReturns}
              returnLeg={returnLeg}
              returnCabin={returnCabin}
              bookingHref={bookingHref}
              onSelectionChange={onSelectionChange!}
            />
          ) : (
            <>
              <FlightSection
                title="Outbound flights"
                description={`${query.departureAirport} to ${query.arrivalAirport} on ${formatDate(query.departureDate)}`}
                page={outbound}
                passengers={query.passengers}
              />
              <FlightSection
                title="Return flights"
                description={`${query.arrivalAirport} to ${query.departureAirport} on ${formatDate(query.returnDate ?? '')}`}
                page={inbound!}
                passengers={query.passengers}
              />
            </>
          )}

          <Pagination
            page={query.page ?? 1}
            totalPages={totalPages}
            limit={query.limit ?? PAGE_SIZE}
            total={roundTrip ? undefined : outbound.total}
            onPageChange={(page) => onQueryChange({ ...query, page })}
          />
        </>
      )}
    </section>
  );
}

/**
 * FLT-12: step 1 picks the outbound, step 2 offers only returns that leave after it lands, and once
 * both are chosen the trip summary shows the two legs and the total before continuing to booking.
 */
function RoundTripSelection({
  query,
  outbound,
  inbound,
  selection,
  outboundLeg,
  outboundCabin,
  returnPage,
  hiddenReturns,
  returnLeg,
  returnCabin,
  bookingHref,
  onSelectionChange,
}: {
  query: FlightSearchQuery;
  outbound: FlightSearchPage;
  inbound: FlightSearchPage;
  selection: FlightSelection;
  outboundLeg: ChosenLeg;
  outboundCabin: FlightSummaryCabin | null;
  returnPage: FlightSearchPage;
  hiddenReturns: number;
  returnLeg: ChosenLeg;
  returnCabin: FlightSummaryCabin | null;
  bookingHref: string | null;
  onSelectionChange: (selection: FlightSelection) => void;
}) {
  const clearReturn = { outboundId: selection.outboundId, outboundCabin: selection.outboundCabin };

  if (!selection.outboundId) {
    return (
      <>
        <FlightSection
          title="Step 1 · Outbound flights"
          description={`${query.departureAirport} to ${query.arrivalAirport} on ${formatDate(query.departureDate)}`}
          page={outbound}
          passengers={query.passengers}
          onSelectCabin={(flight, cabin) => onSelectionChange({ outboundId: flight.id, outboundCabin: cabin.cabinClass })}
        />
        {outbound.items.length > 0 ? (
          <p className="flight-step-hint">
            Choose your outbound flight first. Return options start from the outbound you pick.
          </p>
        ) : null}
      </>
    );
  }

  if (outboundLeg.error) {
    return <FlightLegError title="Could not load your outbound flight" error={outboundLeg.error} onRetry={outboundLeg.retry} />;
  }
  if (outboundLeg.isLoading || !outboundLeg.summary) return <FlightLegLoading label="Loading your outbound flight" />;
  if (!outboundCabin) {
    return <LegUnavailable onChooseAgain={() => onSelectionChange({})} />;
  }

  return (
    <>
      <section className="flight-selection" aria-label="Your outbound flight">
        <SelectionRow
          label="Your outbound"
          flight={outboundLeg.summary}
          cabin={outboundCabin}
          passengers={query.passengers}
          changeLabel="Change flight"
          onChange={() => onSelectionChange({})}
        />
      </section>

      <FlightSection
        title="Step 2 · Return flights"
        description={`${outboundLeg.summary.arrivalAirport} to ${outboundLeg.summary.departureAirport} on ${formatDate(
          query.returnDate ?? '',
        )}`}
        note={
          hiddenReturns > 0
            ? `${hiddenReturns} ${hiddenReturns === 1 ? 'flight leaves' : 'flights leave'} before your outbound lands and ${
                hiddenReturns === 1 ? 'is' : 'are'
              } hidden.`
            : undefined
        }
        page={returnPage}
        passengers={query.passengers}
        selectedId={selection.returnId}
        selectedCabin={selection.returnCabin}
        onSelectCabin={(flight, cabin) =>
          onSelectionChange({ ...clearReturn, returnId: flight.id, returnCabin: cabin.cabinClass })
        }
      />

      {selection.returnId ? (
        returnLeg.error ? (
          <FlightLegError title="Could not load your return flight" error={returnLeg.error} onRetry={returnLeg.retry} />
        ) : returnLeg.isLoading || !returnLeg.summary ? (
          <FlightLegLoading label="Loading your return flight" />
        ) : !returnCabin ? (
          <LegUnavailable onChooseAgain={() => onSelectionChange(clearReturn)} />
        ) : (
          <TripSummary
            outbound={outboundLeg.summary}
            outboundCabin={outboundCabin}
            inbound={returnLeg.summary}
            inboundCabin={returnCabin}
            passengers={query.passengers}
            bookingHref={bookingHref}
            onChangeOutbound={() => onSelectionChange({})}
            onChangeReturn={() => onSelectionChange(clearReturn)}
          />
        )
      ) : inbound.items.length === 0 ? null : (
        <p className="flight-step-hint">Now choose your return flight to see the whole trip.</p>
      )}
    </>
  );
}

interface ChosenLeg {
  summary: FlightSummary | null;
  isLoading: boolean;
  error: unknown;
  retry: () => void;
}

/**
 * The chosen leg from the current page when it is there (the usual case), otherwise from the public
 * flight details, so the summary survives paging, filtering, a reload and the Back button.
 */
function useChosenLeg(id: string | undefined, known: FlightSearchItem | undefined): ChosenLeg {
  const key = id && !known ? flightDetailsKey(id) : null;
  const { data, error, isLoading, mutate } = useApi<FlightDetails>(key);
  const summary = known ? summaryFromSearchItem(known) : data ? summaryFromDetails(data) : null;
  return { summary, isLoading: Boolean(key) && isLoading, error, retry: () => void mutate() };
}

function FlightSection({
  title,
  description,
  note,
  page,
  passengers,
  selectedId,
  selectedCabin,
  onSelectCabin,
}: {
  title: string;
  description?: string;
  note?: string;
  page: FlightSearchPage;
  passengers: number;
  selectedId?: string;
  selectedCabin?: FlightCabinClass;
  onSelectCabin?: (flight: FlightSearchItem, cabin: FlightCabinOption) => void;
}) {
  return (
    <div className="flight-section">
      <div className="flight-section-header">
        <h3 className="flight-section-title">{title}</h3>
        {description ? <p className="flight-section-description">{description}</p> : null}
        {note ? <p className="flight-section-description">{note}</p> : null}
      </div>
      {page.items.length === 0 ? (
        <EmptyState {...emptyMessages.flightSearch} headingLevel={4} />
      ) : (
        <ul className="flight-list">
          {page.items.map((flight) => (
            <li key={flight.id}>
              <FlightResultCard
                flight={flight}
                passengers={passengers}
                detailsHref={`/flights/${encodeURIComponent(flight.id)}?passengers=${passengers}`}
                selectedCabin={flight.id === selectedId ? selectedCabin : undefined}
                onSelectCabin={onSelectCabin ? (cabin) => onSelectCabin(flight, cabin) : undefined}
              />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** One chosen leg: flight, local times, cabin and what it costs for the party. */
function SelectionRow({
  label,
  flight,
  cabin,
  passengers,
  changeLabel,
  onChange,
}: {
  label: string;
  flight: FlightSummary;
  cabin: FlightSummaryCabin;
  passengers: number;
  changeLabel: string;
  onChange: () => void;
}) {
  return (
    <div className="flight-selection-row">
      <div className="flight-selection-row-header">
        <p className="flight-selection-label">
          {label}: {flight.airlineName} {flight.flightNumber}
        </p>
        <button type="button" className="btn btn-sm" onClick={onChange}>
          {changeLabel}
        </button>
      </div>
      <p className="flight-selection-route">
        {flight.departureAirport} <span aria-hidden="true">&#8594;</span> {flight.arrivalAirport} ·{' '}
        {CABIN_LABELS[cabin.cabinClass]}
      </p>
      <p className="flight-selection-times">
        {formatInZone(flight.departureAt, flight.departureTimeZone, { showZone: true })} <span aria-hidden="true">&#8594;</span>{' '}
        {formatInZone(flight.arrivalAt, flight.arrivalTimeZone, { showZone: true })}
      </p>
      <p className="flight-selection-fare">
        <strong>{formatMoney(cabin.priceCents, flight.currency)}</strong> per passenger ·{' '}
        {formatMoney(cabin.priceCents * passengers, flight.currency)} for {passengers}{' '}
        {passengers === 1 ? 'passenger' : 'passengers'}
      </p>
    </div>
  );
}

/** FLT-12: both chosen legs and the total, shown before the traveller continues to the booking page. */
function TripSummary({
  outbound,
  outboundCabin,
  inbound,
  inboundCabin,
  passengers,
  bookingHref,
  onChangeOutbound,
  onChangeReturn,
}: {
  outbound: FlightSummary;
  outboundCabin: FlightSummaryCabin;
  inbound: FlightSummary;
  inboundCabin: FlightSummaryCabin;
  passengers: number;
  bookingHref: string | null;
  onChangeOutbound: () => void;
  onChangeReturn: () => void;
}) {
  const total = tripTotalCents(outboundCabin.priceCents, inboundCabin.priceCents, passengers);
  return (
    <section className="flight-selection" aria-labelledby="flight-trip-heading">
      <h3 id="flight-trip-heading" className="flight-selection-title">
        Your trip
      </h3>
      <SelectionRow
        label="Outbound"
        flight={outbound}
        cabin={outboundCabin}
        passengers={passengers}
        changeLabel="Change outbound"
        onChange={onChangeOutbound}
      />
      <SelectionRow
        label="Return"
        flight={inbound}
        cabin={inboundCabin}
        passengers={passengers}
        changeLabel="Change return"
        onChange={onChangeReturn}
      />
      <p className="flight-selection-total" role="status">
        <span>
          Total for {passengers} {passengers === 1 ? 'passenger' : 'passengers'}
        </span>
        <span>{formatMoney(total, outbound.currency)}</span>
      </p>
      <p className="field-hint">
        Fares are per passenger. The final total is confirmed at booking, where passenger types are entered.
      </p>
      {bookingHref ? (
        <p className="flight-selection-actions">
          <Link className="btn btn-primary" href={bookingHref}>
            Continue to booking
          </Link>
        </p>
      ) : null}
    </section>
  );
}

function LegUnavailable({ onChooseAgain }: { onChooseAgain: () => void }) {
  return (
    <>
      <Alert variant="warning" title="This fare is no longer available" hint="Choose another flight to continue.">
        <p>The cabin you picked is no longer offered on this flight.</p>
      </Alert>
      <p>
        <button type="button" className="btn" onClick={onChooseAgain}>
          Choose another flight
        </button>
      </p>
    </>
  );
}

function FlightLegLoading({ label }: { label: string }) {
  return (
    <div className="flight-selection" aria-busy="true">
      <Spinner label={label} />
      <Skeleton lines={2} />
    </div>
  );
}

function FlightLegError({ title, error, onRetry }: { title: string; error: unknown; onRetry: () => void }) {
  const { message, hint } = toFriendlyError(error);
  return (
    <Alert variant="error" title={title} hint={hint} onRetry={onRetry}>
      {message}
    </Alert>
  );
}

function FlightResultsLoading() {
  return (
    <div className="card flight-loading" aria-busy="true">
      <Spinner label="Loading flights" />
      <Skeleton lines={4} />
    </div>
  );
}

function FlightResultsError({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  const { message, hint } = toFriendlyError(error);
  return (
    <Alert variant="error" title="Could not load flights" hint={hint} onRetry={onRetry}>
      {message}
    </Alert>
  );
}

/** A calendar date from the URL, shown without a time-zone shift (it is the same date everywhere). */
function formatDate(text: string): string {
  if (!text) return '';
  return formatInZone(`${text}T00:00:00Z`, 'UTC', { dateOnly: true });
}
