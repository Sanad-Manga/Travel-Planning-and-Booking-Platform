import type { Metadata } from 'next';
import { AirlineHome } from '@/features/airline/components/AirlineHome';
import { loadAirlineHome } from '@/features/airline/server';

export const metadata: Metadata = { title: 'Airline | Travel Planning and Booking Platform' };

export default async function AirlinePage() {
  return <AirlineHome initial={await loadAirlineHome()} />;
}
