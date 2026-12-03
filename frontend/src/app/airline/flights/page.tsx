import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { RequireRole } from '@/components/RequireRole';
import { MyFlightsList } from '@/features/airline/components/MyFlightsList';
import { myFlightsKey, type MyFlightsPage } from '@/features/airline/api';
import { serverApi } from '@/lib/serverApi';

export const metadata: Metadata = { title: 'My flights | Travel Planning and Booking Platform' };

type SearchParams = Record<string, string | string[] | undefined>;

const PAGE_SIZE = 10;

function firstValue(value: string | string[] | undefined): string {
  return typeof value === 'string' ? value : '';
}

function parsePage(value: string): number {
  const parsed = Number(value);
  return /^\d+$/.test(value) && Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

function pageHref(page: number): string {
  return page > 1 ? `/airline/flights?page=${page}` : '/airline/flights';
}

export default async function MyFlightsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const page = parsePage(firstValue(params.page));
  const result = await serverApi<MyFlightsPage>(myFlightsKey({ page, limit: PAGE_SIZE }).replace(/^\/api/, ''));

  if (result.ok && page > Math.max(1, result.data.totalPages)) {
    redirect(pageHref(Math.max(1, result.data.totalPages)));
  }

  return (
    <RequireRole roles={['AIRLINE_MODERATOR']}>
      <MyFlightsList page={page} initialData={result.ok ? result.data : undefined} />
    </RequireRole>
  );
}
