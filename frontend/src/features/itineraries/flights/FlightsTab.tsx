'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import { withQuery } from '@/api/types';
import { useApi } from '@/api/useApi';
import { Alert } from '@/components/Alert';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { AirportPicker } from '@/components/pickers';
import { SelectField } from '@/components/SelectField';
import { Skeleton } from '@/components/Skeleton';
import { Spinner } from '@/components/Spinner';
import { TextField } from '@/components/TextField';
import { CABIN_CLASSES, CABIN_LABELS } from '@/features/flights/searchParams';
import { ApiError } from '@/lib/api';
import { toFriendlyError } from '@/lib/apiError';
import { formatInZone } from '@/lib/formatInZone';
import { itineraryPath, type Itinerary } from '../api';
import { ItineraryNotFound, isMissing } from '../components/ItineraryNotFound';
import { ItineraryTabs } from '../components/ItineraryTabs';
import { useCityNames } from '../useCities';
import { FlightResults, type ItineraryFlights } from './FlightResults';
import { flightTabQuery, parseFlightTab, validateFlightTab, type FlightTabErrors, type FlightTabSearch, type FlightTabValues } from './flightTab';
import styles from './flightsTab.module.css';

const PAGE_SIZE = 10;
const calendarDate = (date: string) => formatInZone(`${date}T00:00:00.000Z`, 'UTC', { dateOnly: true });

function FlightForm({ initial, serverErrors, onSearch }: { initial: FlightTabValues; serverErrors: FlightTabErrors; onSearch: (values: FlightTabValues) => void }) {
  const [values, setValues] = useState(initial);
  const [checked, setChecked] = useState<FlightTabErrors>({});
  // The backend's field errors stay until a new search replaces this form: sending the same search again
  // changes nothing in the address, so hiding them would leave the page with no message at all.
  const errors = Object.keys(checked).length > 0 ? checked : serverErrors;
  const set = (change: Partial<FlightTabValues>) => setValues((current) => ({ ...current, ...change }));

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = validateFlightTab(values);
    setChecked(found);
    if (Object.keys(found).length === 0) onSearch(values);
  }

  return (
    <form className={styles.form} aria-label="Find flights for this trip" noValidate onSubmit={submit}>
      <AirportPicker label="Flying from" required value={values.departureAirport} onChange={(departureAirport) => set({ departureAirport })} error={errors.departureAirport} />
      <SelectField label="Trip type" value={values.tripType} onChange={(event) => set({ tripType: event.target.value as FlightTabValues['tripType'] })}>
        <option value="ROUND_TRIP">Round trip</option>
        <option value="ONE_WAY">One way</option>
      </SelectField>
      <div className={styles.pair}>
        <TextField label="Outbound date" type="date" required value={values.departureDate} error={errors.departureDate} onChange={(event) => set({ departureDate: event.target.value })} />
        {values.tripType === 'ROUND_TRIP' ? (
          <TextField label="Return date" type="date" required value={values.returnDate} error={errors.returnDate} onChange={(event) => set({ returnDate: event.target.value })} />
        ) : null}
        <TextField label="Passengers" required inputMode="numeric" value={values.passengers} error={errors.passengers} onChange={(event) => set({ passengers: event.target.value })} />
        <SelectField label="Cabin" value={values.cabinClass} error={errors.cabinClass} onChange={(event) => set({ cabinClass: event.target.value })}>
          <option value="">Any cabin</option>
          {CABIN_CLASSES.map((cabin) => (
            <option key={cabin} value={cabin}>
              {CABIN_LABELS[cabin]}
            </option>
          ))}
        </SelectField>
      </div>
      <div className="row-actions">
        <button type="submit" className="btn btn-primary">
          Find flights
        </button>
      </div>
    </form>
  );
}

/** The page of one search. Mounted anew for each search, so a new search starts on page 1. */
function FlightSearchResults({ id, search, initial, onSearch }: { id: string; search: FlightTabSearch | null; initial: FlightTabValues; onSearch: (values: FlightTabValues) => void }) {
  const [page, setPage] = useState(1);
  const key = search ? withQuery(`${itineraryPath(id)}/flights`, { ...search, page, limit: PAGE_SIZE }) : null;
  const { data, error, mutate } = useApi<ItineraryFlights>(key);

  const details = error instanceof ApiError ? error.details : [];
  const airportError = details.find((detail) => detail.field === 'departureAirport')?.message;
  const otherReasons = details.filter((detail) => detail.field !== 'departureAirport').map((detail) => detail.message).join(' ');

  function results() {
    if (!search) return null;
    if (error) {
      // An airport problem is shown on the airport box.
      if (airportError && !otherReasons) return null;
      const friendly = toFriendlyError(error);
      return (
        <Alert variant="error" hint={friendly.hint} onRetry={friendly.retryable ? () => void mutate() : undefined}>
          {otherReasons || friendly.message}
        </Alert>
      );
    }
    if (!data) return <Skeleton lines={5} />;
    return (
      <section aria-labelledby="flight-tab-results">
        <h2 id="flight-tab-results">
          Flights from {data.departureAirport} on {calendarDate(data.departureDate)}
          {data.returnDate ? `, back on ${calendarDate(data.returnDate)}` : ''}
        </h2>
        <p className="field-hint">Times are shown in each airport&apos;s own time zone and fares are per passenger.</p>
        <FlightResults data={data} passengers={search.passengers} page={page} onPageChange={setPage} />
      </section>
    );
  }

  return (
    <div className={styles.layout}>
      <Card title="Your flight">
        <FlightForm key={airportError ?? 'form'} initial={initial} serverErrors={airportError ? { departureAirport: airportError } : {}} onSearch={onSearch} />
      </Card>
      {results()}
    </div>
  );
}

function FlightsForTrip({ id, trip }: { id: string; trip: Itinerary }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const cityName = useCityNames();

  if (trip.days.length === 0) {
    return <EmptyState title="Add a day first" description="Flights are searched to the city of your first day." action={{ label: 'Plan your days', href: `/itineraries/${id}` }} />;
  }

  const applied = parseFlightTab(searchParams, trip);
  return (
    <>
      <p>Flying to {cityName(trip.days[0].cityId)}, the city of your first day.</p>
      <FlightSearchResults
        key={searchParams.toString()}
        id={id}
        search={applied.search}
        initial={applied.values}
        onSearch={(values) => router.push(`${pathname}?${flightTabQuery(values)}`)}
      />
    </>
  );
}

/** ITN-26: flights from an airport the traveller chooses to the city the itinerary starts in. */
export function FlightsTab({ id }: { id: string }) {
  const { data, error, isLoading, mutate } = useApi<Itinerary>(itineraryPath(id));

  if (error && isMissing(error)) return <ItineraryNotFound />;
  if (!data) {
    if (isLoading) return <Spinner label="Loading itinerary" />;
    const friendly = toFriendlyError(error);
    return (
      <Alert variant="error" hint={friendly.hint} onRetry={() => void mutate()}>
        {friendly.message}
      </Alert>
    );
  }

  return (
    <>
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Itineraries', href: '/itineraries' }, { label: data.title, href: `/itineraries/${id}` }, { label: 'Flights' }]} />
      <PageHeader title={`Flights for ${data.title}`} description="Search flights to the start of your trip, one way or round trip." />
      <ItineraryTabs id={id} current="flights" />
      {/* The search lives in the address; reading it needs a Suspense boundary. */}
      <Suspense fallback={<Spinner label="Loading flight search" />}>
        <FlightsForTrip id={id} trip={data} />
      </Suspense>
    </>
  );
}
