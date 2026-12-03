'use client';

import { useId, useState } from 'react';
import { hotelReservationsEndpoint, type HotelReservation } from '@/api/hotels';
import { usePaginated } from '@/api/usePaginated';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { DataTable, type TableColumn } from '@/components/DataTable';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { StatusBadge } from '@/components/StatusBadge';
import { useAuth } from '@/components/AuthProvider';
import { formatCalendarDate } from '@/features/itineraries/format';
import { toFriendlyError } from '@/lib/apiError';
import { formatMoney } from '@/lib/formatMoney';
import styles from './hotelModerator.module.css';

type ReservationStatus = HotelReservation['status'];
type StatusFilter = ReservationStatus | '';

const STATUSES: { value: ReservationStatus; label: string }[] = [
  { value: 'PENDING_PAYMENT', label: 'Awaiting payment' },
  { value: 'CONFIRMED', label: 'Confirmed' },
  { value: 'COMPLETED', label: 'Completed' },
  { value: 'EXPIRED', label: 'Expired' },
  { value: 'CANCELLED', label: 'Cancelled' },
];

function isReservationStatus(value: string): value is ReservationStatus {
  return STATUSES.some((option) => option.value === value);
}

const columns: TableColumn<HotelReservation>[] = [
  {
    id: 'reference',
    header: 'Reference',
    cell: (reservation) => <strong>{reservation.bookingReference ?? 'Pending payment'}</strong>,
  },
  { id: 'guest', header: 'Guest', cell: (reservation) => reservation.guest.name },
  {
    id: 'dates',
    header: 'Stay dates',
    cell: (reservation) => (
      <div>
        <div><span className="field-hint">Check-in: </span><time dateTime={reservation.checkIn}>{formatCalendarDate(reservation.checkIn)}</time></div>
        <div><span className="field-hint">Check-out: </span><time dateTime={reservation.checkOut}>{formatCalendarDate(reservation.checkOut)}</time></div>
      </div>
    ),
  },
  {
    id: 'amount',
    header: 'Amount',
    cell: (reservation) => (
      <span>{formatMoney(reservation.totalCents, reservation.currency)} <span className="field-hint">{reservation.currency}</span></span>
    ),
  },
  { id: 'status', header: 'Status', cell: (reservation) => <StatusBadge status={reservation.status} /> },
];

export function HotelReservationsClient() {
  const { user, loading } = useAuth();
  const hotelId = user?.role === 'HOTEL_MODERATOR' ? user.hotelId ?? null : null;
  const [status, setStatus] = useState<StatusFilter>('');
  const filterId = useId();
  const list = usePaginated<HotelReservation>(
    hotelId ? hotelReservationsEndpoint(hotelId) : null,
    status ? { status } : {},
  );
  const friendly = list.error ? toFriendlyError(list.error) : null;
  const statusError = friendly?.fieldErrors.status;

  if (loading && !hotelId) {
    return <p role="status" aria-busy="true">Loading your hotel reservations…</p>;
  }

  if (!hotelId) {
    return (
      <>
        <Breadcrumbs items={[{ label: 'Hotel', href: '/hotel' }, { label: 'Reservations' }]} />
        <PageHeader title="Reservations" description="Review guest stays at your hotel." />
        <div className="alert alert-error" role="alert">
          Your moderator account is not linked to a hotel. Ask an admin to assign one.
        </div>
      </>
    );
  }

  const filtered = status !== '';

  return (
    <>
      <Breadcrumbs items={[{ label: 'Hotel', href: '/hotel' }, { label: 'Reservations' }]} />
      <PageHeader title="Reservations" description="Review guest stays and reservation status for your hotel." />

      <section className={styles.card} aria-labelledby="reservation-filters-title">
        <h2 id="reservation-filters-title">Filter reservations</h2>
        <div className="field">
          <label className="field-label" htmlFor={filterId}>Reservation status</label>
          <select
            id={filterId}
            className="field-input"
            value={status}
            aria-invalid={statusError ? true : undefined}
            aria-describedby={statusError ? `${filterId}-error` : undefined}
            onChange={(event) => setStatus(isReservationStatus(event.target.value) ? event.target.value : '')}
          >
            <option value="">All statuses</option>
            {STATUSES.map(({ value, label }) => <option key={value} value={value}>{label}</option>)}
          </select>
          {statusError ? <span className="field-error" id={`${filterId}-error`}>{statusError}</span> : null}
        </div>
      </section>

      <section className={styles.card} aria-label="Hotel reservations">
        {list.isValidating && !list.isLoading && !list.error ? (
          <p className="field-hint" role="status">Updating reservations…</p>
        ) : null}
        <DataTable
          caption="Hotel reservations"
          columns={columns}
          rows={list.items}
          rowKey={(reservation) => reservation.id}
          isLoading={list.isLoading}
          error={list.error}
          onRetry={friendly?.retryable ? () => void list.revalidate() : undefined}
          emptyTitle={filtered ? 'No reservations match this status' : 'No reservations found'}
        />
        {!list.error && list.data && list.data.total > 0 ? (
          <Pagination {...list.data} onPageChange={list.setPage} />
        ) : null}
      </section>
    </>
  );
}
