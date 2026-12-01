'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import type { HotelSearchFilters } from '@/api/hotels';
import { Alert } from '@/components/Alert';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { HotelFilterBar } from './HotelFilterBar';
import { HotelResults } from './HotelResults';
import { HotelSearchForm } from './HotelSearchForm';
import {
  DEFAULT_HOTEL_SEARCH_FORM,
  formValuesToSearchParams,
  parseHotelSearchParams,
  type HotelFilterValues,
  type HotelSearchBaseValues,
  type HotelSearchFormValues,
  type SortChoice,
} from './hotelSearch';
import styles from './hotels.module.css';

/** A stable string for one group of URL values, used as the child's `key` to reset only that group. */
function keyOf(params: URLSearchParams, keys: readonly string[]): string {
  return keys.map((key) => `${key}=${params.get(key) ?? ''}`).join('&');
}

const BASE_KEYS = ['cityId', 'countryCode', 'checkIn', 'checkOut', 'guests', 'rooms'] as const;
const FILTER_KEYS = ['minPrice', 'maxPrice', 'minRating'] as const;

/**
 * HTL-11 / HTL-12: the hotel search page.
 *
 * The URL is the source of truth for the applied search. The form and the filters are drafts on top
 * of it, and each is keyed by only the URL values it edits, so changing the sort keeps an unsaved
 * price edit while a new search refreshes the destination and dates.
 *
 * - "Search hotels" pushes a new history entry (Back returns to the previous search).
 * - "Apply filters" and a sort change replace the current entry.
 * - No request is made until the URL describes a complete, valid search.
 */
export function HotelSearch() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const parsed = parseHotelSearchParams(searchParams);
  const baseKey = keyOf(searchParams, BASE_KEYS);
  const filterKey = keyOf(searchParams, FILTER_KEYS);

  function navigate(values: HotelSearchFormValues, mode: 'push' | 'replace') {
    const query = formValuesToSearchParams(values).toString();
    const href = query ? `${pathname}?${query}` : pathname;
    if (mode === 'push') router.push(href);
    else router.replace(href);
  }

  function search(base: HotelSearchBaseValues) {
    // Starting a new search keeps the filters and sort already applied, if there are any.
    const applied = parsed.filters ? parsed.values : DEFAULT_HOTEL_SEARCH_FORM;
    navigate({ ...applied, ...base }, 'push');
  }

  function applyFilters(filters: HotelFilterValues) {
    if (!parsed.filters) return;
    navigate({ ...parsed.values, ...filters }, 'replace');
  }

  function changeSort(sort: SortChoice) {
    if (!parsed.filters) return;
    navigate({ ...parsed.values, sort }, 'replace');
  }

  const filters: HotelSearchFilters | null = parsed.filters;

  return (
    <div className={styles.search}>
      <Card title={filters ? 'Search again' : 'Where and when'}>
        <HotelSearchForm key={baseKey} initial={parsed.values} onSearch={search} />
      </Card>

      {filters ? (
        <>
          <HotelFilterBar key={`${baseKey}|${filterKey}`} initial={parsed.values} onApply={applyFilters} onSort={changeSort} />
          <HotelResults filters={filters} />
        </>
      ) : parsed.hadSearch ? (
        <Alert variant="warning" title="This hotel search link is incomplete">
          Check the destination and dates below, then search again.
        </Alert>
      ) : (
        <EmptyState
          icon="🏨"
          title="Start with a destination"
          description="Choose a city or country and your stay dates to see hotels with rooms free."
        />
      )}
    </div>
  );
}
