import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { SWRConfig, type Cache } from 'swr';
import { swrDefaults } from '@/api/useApi';
import { ConfirmProvider } from '@/components/ConfirmProvider';
import type { Activity } from './api';

/** Test-only helpers shared by the itinerary screen tests. */
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

export const apiError = (status: number, message: string, details?: Array<{ field: string; message: string }>) =>
  json({ statusCode: status, message, details }, status);

export const page = <T,>(items: T[], extra: Partial<{ page: number; total: number; totalPages: number }> = {}) => ({
  items,
  page: 1,
  limit: 10,
  total: items.length,
  totalPages: items.length ? 1 : 0,
  ...extra,
});

export const countries = page([
  { code: 'AE', name: 'United Arab Emirates', currencyCode: 'AED' },
  { code: 'EG', name: 'Egypt', currencyCode: 'EGP' },
]);

export const egyptTrip = {
  id: 'a1',
  title: 'Two weeks in Egypt',
  countryCodes: ['EG', 'AE'],
  startDate: '2026-12-20',
  dayCount: 5,
  visibility: 'PRIVATE',
  isHidden: false,
  updatedAt: '2026-11-20T10:00:00.000Z',
};

/** Pass the same `cache` twice to model leaving a screen and coming back to it. */
export function mountWithProviders(ui: ReactElement, cache: Cache = new Map()) {
  return render(
    <SWRConfig value={{ ...swrDefaults, provider: () => cache, dedupingInterval: 0 }}>
      <ConfirmProvider>{ui}</ConfirmProvider>
    </SWRConfig>,
  );
}

export const cities = page([
  { cityId: 'cairo', name: 'Cairo', countryCode: 'EG' },
  { cityId: 'dubai', name: 'Dubai', countryCode: 'AE' },
]);

export const activityOf = (id: string, name: string, extra: Partial<Activity> = {}): Activity => ({
  id,
  itineraryId: 'a1',
  dayId: 'd1',
  name,
  description: '',
  time: null,
  costCents: null,
  currency: 'USD',
  images: [],
  ...extra,
});

export const dayOf = (id: string, cityId: string, notes = '', activities: Activity[] = []) => ({ id, cityId, notes, activities });

/** A trip as the backend answers it: day numbers, dates and city groups derived from the order of the days. */
export function tripWith(days: Array<ReturnType<typeof dayOf>>) {
  const dated = days.map((day, index) => ({
    ...day,
    dayNumber: index + 1,
    date: new Date(Date.UTC(2026, 11, 20 + index)).toISOString().slice(0, 10),
  }));
  const cityGroups: Array<{ cityId: string; fromDayNumber: number; toDayNumber: number; dayCount: number; startDate: string; endDate: string; subtotalCents: number }> = [];
  for (const day of dated) {
    const last = cityGroups.at(-1);
    if (last && last.cityId === day.cityId) {
      Object.assign(last, { toDayNumber: day.dayNumber, dayCount: last.dayCount + 1, endDate: day.date, subtotalCents: last.subtotalCents + 1500 });
    } else {
      cityGroups.push({ cityId: day.cityId, fromDayNumber: day.dayNumber, toDayNumber: day.dayNumber, dayCount: 1, startDate: day.date, endDate: day.date, subtotalCents: 1500 });
    }
  }
  return {
    id: 'a1',
    authorId: 'u1',
    title: 'Two weeks in Egypt',
    countryCodes: ['EG', 'AE'],
    startDate: '2026-12-20',
    visibility: 'PRIVATE',
    isHidden: false,
    days: dated,
    cityGroups,
    transportCosts: [],
    budgets: [],
    clonedFrom: null,
    createdAt: '2026-11-20T10:00:00.000Z',
    updatedAt: '2026-11-20T10:00:00.000Z',
  };
}
