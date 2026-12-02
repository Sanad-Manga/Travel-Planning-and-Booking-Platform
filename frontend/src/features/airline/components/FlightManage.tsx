'use client';

import { useState } from 'react';
import { Alert } from '@/components/Alert';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { Card } from '@/components/Card';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { StatusBadge } from '@/components/StatusBadge';
import { useApi } from '@/api/useApi';
import { toFriendlyError } from '@/lib/apiError';
import { formatInZone } from '@/lib/formatInZone';
import { flightKey, type FlightDetails } from '../api';
import { CabinsPanel } from './CabinsPanel';
import { CancelFlightPanel } from './CancelFlightPanel';
import { FlightTimesForm } from './FlightTimesForm';

/** FLT-04 / FLT-05 / FLT-06: one flight of the airline moderator: change it, manage its cabins, cancel it. */
export function FlightManage({ flightId }: { flightId: string }) {
  const flight = useApi<FlightDetails>(flightKey(flightId));
  // The refund summary lives in the cancel panel, so keep it mounted after the refetch turns the flight CANCELLED.
  const [justCancelled, setJustCancelled] = useState(false);
  const crumbs = [{ label: 'Home', href: '/airline' }, { label: 'Flights', href: '/airline/flights' }];

  if (flight.isLoading) return <Skeleton lines={6} />;
  if (flight.error || !flight.data) {
    const { message, hint, retryable } = toFriendlyError(flight.error);
    return (
      <>
        <Breadcrumbs items={[...crumbs, { label: 'Flight' }]} />
        <Alert variant="error" hint={hint} onRetry={retryable ? () => void flight.mutate() : undefined}>
          {message}
        </Alert>
      </>
    );
  }

  const data = flight.data;
  const scheduled = data.status === 'SCHEDULED';
  const refresh = () => void flight.mutate();
  const afterCancel = () => {
    setJustCancelled(true);
    refresh();
  };
  return (
    <>
      <Breadcrumbs items={[...crumbs, { label: data.flightNumber }]} />
      <PageHeader title={`Flight ${data.flightNumber}`} description={`${data.departureAirport.iataCode} to ${data.arrivalAirport.iataCode}, departs ${formatInZone(data.departureAt, data.departureAirport.timeZone, { showZone: true })}`} />
      <p>
        Status: <StatusBadge status={data.status} />
      </p>
      {scheduled ? null : <Alert variant="info">This flight is {data.status === 'CANCELLED' ? 'cancelled' : 'no longer scheduled'}, so it can only be viewed.</Alert>}
      <Card title="Cabins">
        <CabinsPanel flightId={data.id} currency={data.currency} editable={scheduled} />
      </Card>
      {scheduled ? (
        <Card title="Route and times">
          <FlightTimesForm key={`${data.departureLocal}${data.arrivalLocal}${data.departureAirport.iataCode}${data.arrivalAirport.iataCode}`} flight={data} onSaved={refresh} />
        </Card>
      ) : null}
      {scheduled || justCancelled ? (
        <Card title="Cancel flight">
          <CancelFlightPanel flightId={data.id} flightNumber={data.flightNumber} currency={data.currency} onCancelled={afterCancel} />
        </Card>
      ) : null}
    </>
  );
}
