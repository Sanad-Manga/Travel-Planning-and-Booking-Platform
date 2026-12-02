import type { Metadata } from 'next';
import { RequireRole } from '@/components/RequireRole';
import { BookingsClient } from './BookingsClient';

export const metadata: Metadata = { title: 'Bookings | Admin | Travel Planning and Booking Platform' };

export default function BookingsPage() {
  return <RequireRole roles={['ADMIN']}><BookingsClient /></RequireRole>;
}
