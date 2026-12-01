'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import type { Schema } from '@/api/types';
import { usePaginated } from '@/api/usePaginated';
import { Alert } from '@/components/Alert';
import { EmptyState } from '@/components/EmptyState';
import { Pagination } from '@/components/Pagination';
import { CityPicker, CountryPicker } from '@/components/pickers';
import { Skeleton } from '@/components/Skeleton';
import { TextField } from '@/components/TextField';
import { toFriendlyError } from '@/lib/apiError';
import { formatCalendarDate, formatDayCount } from '../format';
import { useCountries } from '../useCountries';
import { exploreQuery, KEYWORD_MAX_LENGTH, parseExploreParams, validateExplore, type ExploreErrors, type ExploreValues } from './exploreFilters';
import styles from './explore.module.css';

type PublicRow = Schema<'PublicItineraryRowDto'>;

function ExploreForm({ initial, onSearch }: { initial: ExploreValues; onSearch: (values: ExploreValues) => void }) {
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState<ExploreErrors>({});
  const set = (change: Partial<ExploreValues>) => setValues((current) => ({ ...current, ...change }));

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = validateExplore(values);
    setErrors(found);
    if (Object.keys(found).length === 0) onSearch(values);
  }

  return (
    <form className={styles.form} aria-label="Search public itineraries" noValidate onSubmit={submit}>
      <TextField
        label="Keyword"
        hint="A title, country or city."
        maxLength={KEYWORD_MAX_LENGTH}
        value={values.q}
        onChange={(event) => set({ q: event.target.value })}
      />
      <div className={styles.filters}>
        {/* A city belongs to one country, so choosing another country clears it. */}
        <CountryPicker value={values.countryCode} onChange={(countryCode) => set({ countryCode, cityId: '' })} />
        <CityPicker value={values.cityId} countryCode={values.countryCode || undefined} onChange={(cityId) => set({ cityId })} />
        <TextField label="Fewest days" inputMode="numeric" value={values.minDays} error={errors.minDays} onChange={(event) => set({ minDays: event.target.value })} />
        <TextField label="Most days" inputMode="numeric" value={values.maxDays} error={errors.maxDays} onChange={(event) => set({ maxDays: event.target.value })} />
      </div>
      <div className="row-actions">
        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </div>
    </form>
  );
}

function ExploreResults({ filters }: { filters: ExploreValues }) {
  const list = usePaginated<PublicRow>('/api/itineraries/public/search', { ...filters });
  const { nameOf } = useCountries();
  const filtered = exploreQuery(filters) !== '';

  if (list.error) {
    const friendly = toFriendlyError(list.error);
    return (
      <Alert variant="error" hint={friendly.hint} onRetry={() => void list.revalidate()}>
        {friendly.message}
      </Alert>
    );
  }
  if (!list.data) return <Skeleton lines={5} />;
  if (list.data.total === 0) {
    return filtered ? (
      <EmptyState title="No itineraries match" description="Try fewer filters or another keyword." action={{ label: 'Clear filters', href: '/explore' }} />
    ) : (
      <EmptyState title="No public itineraries yet" description="When a traveller makes a trip public, it shows here." />
    );
  }

  return (
    <>
      <ul className={`grid-cards ${styles.results}`} aria-label="Public itineraries">
        {list.items.map((trip) => (
          <li key={trip.id} className="card">
            <h2 className="card-title">
              <Link className={styles.title} href={`/explore/${trip.id}`}>
                {trip.title}
              </Link>
            </h2>
            <p className={styles.countries}>{trip.countryCodes.map(nameOf).join(', ')}</p>
            <p className={styles.meta}>
              <span>{formatDayCount(trip.dayCount)}</span>
              <span>Starts {formatCalendarDate(trip.startDate)}</span>
            </p>
          </li>
        ))}
      </ul>
      {list.data.totalPages > 1 ? <Pagination {...list.data} onPageChange={list.setPage} /> : null}
    </>
  );
}

/** ITN-21: search public itineraries. The address holds the applied search, so it can be shared and Back works. */
export function ExploreSearch() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const applied = parseExploreParams(searchParams);
  const key = exploreQuery(applied);

  return (
    <div className={styles.search}>
      <ExploreForm
        key={key}
        initial={applied}
        onSearch={(values) => {
          const query = exploreQuery(values);
          router.push(query ? `${pathname}?${query}` : pathname);
        }}
      />
      <ExploreResults filters={applied} />
    </div>
  );
}
