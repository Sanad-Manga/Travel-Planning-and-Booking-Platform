'use client';

import { useState } from 'react';
import { DataTable, type TableColumn } from '@/components/DataTable';
import { useApi } from '@/api/useApi';
import { formatMoney } from '@/lib/formatMoney';
import { cabinsKey, type Cabin, type CabinPage } from '../api';
import { CABIN_LABELS } from '../cabinForm';
import { CabinForm } from './CabinForm';

/** FLT-04: the cabins of one flight, with add and edit. Read only once the flight is no longer scheduled. */
export function CabinsPanel({ flightId, currency, editable }: { flightId: string; currency: string; editable: boolean }) {
  const list = useApi<CabinPage>(cabinsKey(flightId));
  const [mode, setMode] = useState<'list' | 'add' | { edit: Cabin }>('list');
  const cabins = list.data?.items ?? [];

  const done = () => {
    setMode('list');
    void list.mutate();
  };

  const columns: TableColumn<Cabin>[] = [
    { id: 'class', header: 'Class', cell: (c) => CABIN_LABELS[c.cabinClass] },
    { id: 'seats', header: 'Seats', cell: (c) => `${c.totalSeats} (${c.bookedSeats} booked, ${c.heldSeats} held, ${c.availableSeats} free)` },
    { id: 'price', header: 'Price', cell: (c) => formatMoney(c.priceCents, c.currency) },
    { id: 'bags', header: 'Bags', cell: (c) => `${c.freeBags} free, up to ${c.maxBagWeightKg} kg` },
    ...(editable
      ? [{ id: 'actions', header: 'Actions', cell: (c: Cabin) => <button type="button" className="btn" onClick={() => setMode({ edit: c })} aria-label={`Edit ${CABIN_LABELS[c.cabinClass]} cabin`}>Edit</button> }]
      : []),
  ];

  if (mode !== 'list') {
    return <CabinForm flightId={flightId} cabin={mode === 'add' ? undefined : mode.edit} takenClasses={cabins.map((c) => c.cabinClass)} currency={currency} onDone={done} onCancel={() => setMode('list')} />;
  }
  return (
    <>
      <DataTable caption="cabins" columns={columns} rows={cabins} rowKey={(c) => c.id} isLoading={list.isLoading} error={list.error} emptyTitle="No cabins yet. Add one so passengers can book this flight." onRetry={() => void list.mutate()} />
      {editable && cabins.length < 4 && !list.isLoading && !list.error ? (
        <button type="button" className="btn btn-primary" onClick={() => setMode('add')}>
          Add a cabin
        </button>
      ) : null}
    </>
  );
}
