import type { Metadata } from 'next';
import { AirlineProfile } from '@/features/airline/components/AirlineProfile';

export const metadata: Metadata = { title: 'Airline profile | Travel Planning and Booking Platform' };

export default function AirlineProfilePage() {
  return <AirlineProfile />;
}
