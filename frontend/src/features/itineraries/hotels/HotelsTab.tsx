'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useState, type FormEvent } from 'react';
import type { HotelSearchItem } from '@/api/hotels';
import { withQuery } from '@/api/types';
import { useApi } from '@/api/useApi';
import { usePaginated } from '@/api/usePaginated';
import { Alert } from '@/components/Alert';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { SelectField } from '@/components/SelectField';
import { Skeleton } from '@/components/Skeleton';
import { Spinner } from '@/components/Spinner';
import { TextField } from '@/components/TextField';
import { ApiError } from '@/lib/api';
import { toFriendlyError } from '@/lib/apiError';
import { formatMoney } from '@/lib/formatMoney';
import { itineraryPath, type CityGroup, type Itinerary } from '../api';
import { ItineraryNotFound, isMissing } from '../components/ItineraryNotFound';
import { ItineraryTabs } from '../components/ItineraryTabs';
import { formatCalendarDate } from '../format';
import { useCityNames } from '../useCities';
import { hasStarted, parseHotelTab, stayOf, validateParty, type Party } from './groupStay';
import styles from './hotelsTab.module.css';

const plural = (count: number, word: string) => `${count} ${count === 1 ? word : `${word}s`}`;

function groupName(group: CityGroup, city: string): string {
  return group.fromDayNumber === group.toDayNumber
    ? `${city}, day ${group.fromDayNumber}`
    : `${city}, days ${group.fromDayNumber} to ${group.toDayNumber}`;
}

function stayText(group: CityGroup): string {
  const { checkIn, checkOut, nights } = stayOf(group);
  return `Check-in ${formatCalendarDate(checkIn)} · check-out ${formatCalendarDate(checkOut)} · ${plural(nights, 'night')}`;
}

interface StayFormProps {
  groups: CityGroup[];
  cityName: (cityId: string) => string;
  initialGroup: number;
  initialParty: Party;
  onSearch: (fromDayNumber: number, party: Party) => void;
}

function StayForm({ groups, cityName, initialGroup, initialParty, onSearch }: StayFormProps) {
  const [fromDayNumber, setFromDayNumber] = useState(initialGroup);
  const [party, setParty] = useState(initialParty);
  const [errors, setErrors] = useState<Partial<Party>>({});
  const selected = groups.find((group) => group.fromDayNumber === fromDayNumber) ?? groups[0];

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = validateParty(party);
    setErrors(found);
    if (Object.keys(found).length === 0) onSearch(selected.fromDayNumber, { guests: party.guests.trim(), rooms: party.rooms.trim() });
  }

  return (
    <form className={styles.form} aria-label="Find hotels for a city stay" noValidate onSubmit={submit}>
      <SelectField label="City stay" value={selected.fromDayNumber} onChange={(event) => setFromDayNumber(Number(event.target.value))}>
        {groups.map((group) => (
          <option key={group.fromDayNumber} value={group.fromDayNumber}>
            {groupName(group, cityName(group.cityId))}
          </option>
        ))}
      </SelectField>
      <p className={styles.stay}>{stayText(selected)}</p>
      <div className={styles.party}>
        <TextField label="Guests" required inputMode="numeric" value={party.guests} error={errors.guests} onChange={(event) => setParty({ ...party, guests: event.target.value })} />
        <TextField label="Rooms" required inputMode="numeric" value={party.rooms} error={errors.rooms} onChange={(event) => setParty({ ...party, rooms: event.target.value })} />
      </div>
      <div className="row-actions">
        <button type="submit" className="btn btn-primary">
          Find hotels
        </button>
      </div>
    </form>
  );
}

function HotelCard({ hotel, stay }: { hotel: HotelSearchItem; stay: { checkIn: string; checkOut: string } }) {
  const titleId = `itinerary-hotel-${hotel.id}`;
  return (
    <article className="card" aria-labelledby={titleId}>
      <h3 id={titleId} className="card-title">
        <Link className={styles.title} href={withQuery(`/hotels/${encodeURIComponent(hotel.id)}`, stay)}>
          {hotel.name}
        </Link>
      </h3>
      <p className={styles.meta}>
        {hotel.cityName}, {hotel.countryName} · {hotel.starRating} out of 5 stars
      </p>
      <p>{plural(hotel.freeRooms, 'room')} free for these dates</p>
      <p className={styles.price}>
        Total for {plural(hotel.nights, 'night')}: <strong>{formatMoney(hotel.cheapestTotalCents, hotel.currency)}</strong>
      </p>
    </article>
  );
}

interface HotelListProps {
  id: string;
  search: { fromDayNumber: number; guests: number; rooms: number };
  stay: { checkIn: string; checkOut: string };
}

function HotelList({ id, search, stay }: HotelListProps) {
  const list = usePaginated<HotelSearchItem>(`${itineraryPath(id)}/hotels`, search);

  if (list.error) {
    const friendly = toFriendlyError(list.error);
    const reasons = list.error instanceof ApiError ? list.error.details.map((detail) => detail.message).join(' ') : '';
    return (
      <Alert variant="error" hint={friendly.hint} onRetry={friendly.retryable ? () => void list.revalidate() : undefined}>
        {reasons || friendly.message}
      </Alert>
    );
  }
  if (!list.data) return <Skeleton lines={5} />;
  if (list.data.total === 0) {
    return <EmptyState title="No hotels are free for this stay" description="Try fewer rooms or guests, or another city stay." />;
  }
  return (
    <>
      <p role="status">
        {plural(list.data.total, 'hotel')} free. Prices are the cheapest option for your guests and rooms.
      </p>
      <div className="grid-cards">
        {list.items.map((hotel) => (
          <HotelCard key={hotel.id} hotel={hotel} stay={stay} />
        ))}
      </div>
      {list.data.totalPages > 1 ? <Pagination {...list.data} onPageChange={list.setPage} /> : null}
    </>
  );
}

function HotelsForTrip({ id, trip }: { id: string; trip: Itinerary }) {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const cityName = useCityNames();
  const applied = parseHotelTab(searchParams);
  const groups = trip.cityGroups;

  if (groups.length === 0) {
    return <EmptyState title="Add a day first" description="Hotels are searched for the city and dates of your days." action={{ label: 'Plan your days', href: `/itineraries/${id}` }} />;
  }

  const chosen = groups.find((group) => group.fromDayNumber === applied.group);

  function results() {
    if (!applied.search) return null;
    if (!chosen) return <Alert variant="warning">Your days have changed since this search. Choose a city stay and search again.</Alert>;
    if (hasStarted(chosen)) {
      return (
        <Alert variant="warning">
          This stay has already started, so hotels cannot be searched for it. <Link href={`/itineraries/${id}/edit`}>Change the start date</Link> to search.
        </Alert>
      );
    }
    const { checkIn, checkOut } = stayOf(chosen);
    return (
      <section aria-labelledby="stay-results">
        <h2 id="stay-results">Hotels for {groupName(chosen, cityName(chosen.cityId))}</h2>
        <p className={styles.stay}>{stayText(chosen)}</p>
        <HotelList id={id} search={applied.search} stay={{ checkIn, checkOut }} />
      </section>
    );
  }

  return (
    <div className={styles.layout}>
      <Card title="Where and who">
        <StayForm
          key={searchParams.toString()}
          groups={groups}
          cityName={cityName}
          initialGroup={chosen?.fromDayNumber ?? groups[0].fromDayNumber}
          initialParty={{ guests: applied.guests, rooms: applied.rooms }}
          onSearch={(fromDayNumber, party) => router.push(`${pathname}?${new URLSearchParams({ group: String(fromDayNumber), ...party })}`)}
        />
      </Card>
      {results()}
    </div>
  );
}

/** ITN-25: pick a city stay of the itinerary and see the hotels that are free for its dates. */
export function HotelsTab({ id }: { id: string }) {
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
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Itineraries', href: '/itineraries' }, { label: data.title, href: `/itineraries/${id}` }, { label: 'Hotels' }]} />
      <PageHeader title={`Hotels for ${data.title}`} description="See which hotels are free in each city of your trip." />
      <ItineraryTabs id={id} current="hotels" />
      {/* The search lives in the address; reading it needs a Suspense boundary. */}
      <Suspense fallback={<Spinner label="Loading hotel search" />}>
        <HotelsForTrip id={id} trip={data} />
      </Suspense>
    </>
  );
}
