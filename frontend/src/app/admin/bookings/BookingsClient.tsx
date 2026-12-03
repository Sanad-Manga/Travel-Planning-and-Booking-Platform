'use client';

import { useId, useState } from 'react';
import { adminBookingsPath, type AdminBooking, type BookingFilters } from '@/api/admin';
import { usePaginated } from '@/api/usePaginated';
import { useAuth } from '@/components/AuthProvider';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { Card } from '@/components/Card';
import { DataTable, type TableColumn } from '@/components/DataTable';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { StatusBadge } from '@/components/StatusBadge';
import { TextField } from '@/components/TextField';
import { toFriendlyError } from '@/lib/apiError';
import { formatInZone } from '@/lib/formatInZone';
import { formatMoney } from '@/lib/formatMoney';
import { bookingDateErrors, isBookingDate } from './bookingDates';
import styles from './bookings.module.css';

const types = { FLIGHT: 'Flight', HOTEL: 'Hotel' } satisfies Record<AdminBooking['type'], string>;
const statuses = {
  PENDING_PAYMENT: 'Awaiting payment', CONFIRMED: 'Confirmed', COMPLETED: 'Completed', EXPIRED: 'Expired', CANCELLED: 'Cancelled',
} satisfies Record<AdminBooking['status'], string>;

function BookingDate({ value, hotel }: { value: string | null; hotel: boolean }) {
  if (!value || (hotel && !isBookingDate(value))) return <>—</>;
  const formatted = formatInZone(value, 'UTC', { dateOnly: hotel, showZone: !hotel });
  return formatted === '—' ? <>—</> : <time dateTime={value}>{formatted}</time>;
}

const columns: TableColumn<AdminBooking>[] = [
  { id: 'reference', header: 'Reference', cell: (booking) => <strong>{booking.bookingReference || 'Unavailable'}</strong> },
  { id: 'type', header: 'Type', cell: (booking) => types[booking.type] },
  { id: 'user', header: 'User', cell: (booking) => booking.user.name || 'Unavailable' },
  { id: 'provider', header: 'Provider', cell: (booking) => booking.provider.name || 'Unavailable' },
  { id: 'dates', header: 'Dates', cell: (booking) => <div className={styles.dates}>
    <span><span className="field-hint">{booking.type === 'FLIGHT' ? 'Departure' : 'Check-in'}: </span><BookingDate value={booking.startDate} hotel={booking.type === 'HOTEL'} /></span>
    <span><span className="field-hint">{booking.type === 'FLIGHT' ? 'Arrival' : 'Check-out'}: </span><BookingDate value={booking.endDate} hotel={booking.type === 'HOTEL'} /></span>
  </div> },
  { id: 'amount', header: 'Amount', cell: (booking) => <span>{formatMoney(booking.totalCents, booking.currency)} <span className="field-hint">{booking.currency}</span></span> },
  { id: 'status', header: 'Status', cell: (booking) => <StatusBadge status={booking.status} /> },
];

export function BookingsClient() {
  const { user, loading } = useAuth();
  return !loading && user?.role === 'ADMIN' && user.status === 'ACTIVE' && !user.mustChangePassword
    ? <BookingList key={user.id} /> : null;
}

function BookingList() {
  const [filters, setFilters] = useState<BookingFilters>({});
  const [incomplete, setIncomplete] = useState({ dateFrom: false, dateTo: false });
  const errors = bookingDateErrors(filters);
  if (incomplete.dateFrom) errors.dateFrom = 'Enter a complete date in YYYY-MM-DD format.';
  if (incomplete.dateTo) errors.dateTo = 'Enter a complete date in YYYY-MM-DD format.';
  const invalid = Boolean(errors.dateFrom || errors.dateTo);
  const list = usePaginated<AdminBooking>(invalid ? null : adminBookingsPath, filters);
  const fieldErrors = list.error?.status === 400 ? toFriendlyError(list.error).fieldErrors : {};
  const errorId = useId();
  const filtered = Object.values(filters).some(Boolean) || invalid;

  function clearFilters() {
    setFilters({});
    setIncomplete({ dateFrom: false, dateTo: false });
    list.setPage(1);
  }

  return <div className={styles.page}>
    <Breadcrumbs items={[{ label: 'Admin', href: '/admin' }, { label: 'Bookings' }]} />
    <PageHeader title="All bookings" description="View flight and hotel bookings. This list is read-only." />
    <Card>
      <div className={styles.filters} role="group" aria-label="Booking filters">
        <div className="field">
          <label className="field-label" htmlFor={errorId + '-type-input'}>Booking type</label>
          <select id={errorId + '-type-input'} className="field-input" aria-invalid={fieldErrors.type ? true : undefined}
            aria-describedby={fieldErrors.type ? errorId + '-type' : undefined} value={filters.type ?? ''} onChange={(event) =>
            setFilters({ ...filters, type: event.target.value as BookingFilters['type'] || undefined })}>
            <option value="">All types</option>
            {Object.entries(types).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {fieldErrors.type && <span className="field-error" id={errorId + '-type'}>{fieldErrors.type}</span>}
        </div>
        <div className="field">
          <label className="field-label" htmlFor={errorId + '-status-input'}>Booking status</label>
          <select id={errorId + '-status-input'} className="field-input" aria-invalid={fieldErrors.status ? true : undefined}
            aria-describedby={fieldErrors.status ? errorId + '-status' : undefined} value={filters.status ?? ''} onChange={(event) =>
            setFilters({ ...filters, status: event.target.value as BookingFilters['status'] || undefined })}>
            <option value="">All statuses</option>
            {Object.entries(statuses).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
          {fieldErrors.status && <span className="field-error" id={errorId + '-status'}>{fieldErrors.status}</span>}
        </div>
        <TextField label="Created from (UTC)" type="date" value={filters.dateFrom ?? ''} error={errors.dateFrom || fieldErrors.dateFrom}
          hint="Inclusive booking creation date."
          onChange={(event) => {
            setIncomplete({ ...incomplete, dateFrom: event.target.validity.badInput });
            setFilters({ ...filters, dateFrom: event.target.value || undefined });
          }} />
        <TextField label="Created to (UTC)" type="date" value={filters.dateTo ?? ''} error={errors.dateTo || fieldErrors.dateTo}
          hint="Inclusive booking creation date."
          onChange={(event) => {
            setIncomplete({ ...incomplete, dateTo: event.target.validity.badInput });
            setFilters({ ...filters, dateTo: event.target.value || undefined });
          }} />
        <button className="btn" type="button" disabled={!filtered} onClick={clearFilters}>Clear filters</button>
      </div>
      <p className="field-hint">Date filters use the UTC date the booking was created, rather than its travel dates.</p>
    </Card>
    <Card>
      <div className={styles.results}>
        {invalid ? <p role="status">Correct the creation dates to load bookings.</p> : <>
          {list.isValidating && !list.isLoading && !list.error && <p className="field-hint" role="status">Updating bookings…</p>}
          <DataTable caption="Bookings" columns={columns} rows={list.items} rowKey={(booking) => booking.type + ':' + booking.id}
            isLoading={list.isLoading} error={list.error} onRetry={() => void list.revalidate()}
            emptyTitle={filtered ? 'No matching bookings' : 'No bookings found'} />
          {!list.error && list.data && list.data.total > 0 && <Pagination {...list.data} onPageChange={list.setPage} />}
        </>}
      </div>
    </Card>
  </div>;
}
