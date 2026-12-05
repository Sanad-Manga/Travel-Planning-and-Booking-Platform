import type { Metadata } from 'next';
import Link from 'next/link';
import { PageHeader } from '@/components/PageHeader';
import { RequireRole } from '@/components/RequireRole';
import styles from '@/features/hotels/hotel-reservations.module.css';

export const metadata: Metadata = { title: 'My bookings | Travel Planning and Booking Platform' };

export default function BookingsPage() {
  return (
    <RequireRole roles={['USER']}>
      <div className={`page ${styles.page}`}>
        <PageHeader title="My bookings" description="Manage your flight bookings and hotel reservations." />
        <section className={`card ${styles.reservationCard}`}>
          <h2>Flight bookings</h2>
          <p>Review your flights, download e-tickets and cancel bookings.</p>
          <Link className="btn btn-primary" href="/bookings/flights">
            View flight bookings
          </Link>
        </section>
        <section className={`card ${styles.reservationCard}`}>
          <h2>Hotel reservations</h2>
          <p>Review upcoming stays, past trips and cancelled reservations.</p>
          <Link className="btn btn-primary" href="/bookings/hotels">
            View hotel reservations
          </Link>
        </section>
      </div>
    </RequireRole>
  );
}
