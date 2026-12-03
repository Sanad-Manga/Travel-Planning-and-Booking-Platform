import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import {
  flightBookingsListKey,
  type FlightBookingGroup,
  type FlightBookingsPage,
} from '@/api/flightBookings';
import { RequireRole } from '@/components/RequireRole';
import { ApiError } from '@/lib/api';
import { serverApi } from '@/lib/serverApi';
import { FlightBookingsList } from '@/features/flights/bookings/FlightBookingsList';

export const metadata: Metadata = { title: 'My flight bookings | Travel Planning and Booking Platform' };

type SearchParams = Record<string, string | string[] | undefined>;

const GROUPS: readonly FlightBookingGroup[] = ['UPCOMING', 'PAST', 'CANCELLED'];

function firstValue(value: string | string[] | undefined): string {
  return typeof value === 'string' ? value : '';
}

function parseGroup(value: string): FlightBookingGroup {
  return GROUPS.includes(value as FlightBookingGroup) ? (value as FlightBookingGroup) : 'UPCOMING';
}

function parsePage(value: string): number {
  const parsed = Number(value);
  return /^\d+$/.test(value) && Number.isSafeInteger(parsed) && parsed > 0 ? parsed : 1;
}

export default async function FlightBookingsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const query = await searchParams;
  const group = parseGroup(firstValue(query.group));
  const page = parsePage(firstValue(query.page));
  let serverData: FlightBookingsPage | undefined;

  try {
    const result = await serverApi<FlightBookingsPage>(flightBookingsListKey({ group, page, limit: 10 }));
    if (result.ok) serverData = result.data;
  } catch (error) {
    if (!(error instanceof ApiError && error.statusCode === 403)) throw error;
  }

  if (serverData && page > Math.max(1, serverData.totalPages)) {
    const params = new URLSearchParams({ group, page: String(Math.max(1, serverData.totalPages)) });
    redirect(`/bookings/flights?${params.toString()}`);
  }

  return (
    <div className="page">
      <RequireRole roles={['USER']}>
        <FlightBookingsList group={group} page={page} initialData={serverData} />
      </RequireRole>
    </div>
  );
}
