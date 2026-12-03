'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { createRoom, roomHref, roomsPath, type Room } from '@/api/rooms';
import { usePaginated } from '@/api/usePaginated';
import { Alert } from '@/components/Alert';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { Card } from '@/components/Card';
import { DataTable, type TableColumn } from '@/components/DataTable';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Pagination } from '@/components/Pagination';
import { Skeleton } from '@/components/Skeleton';
import { useToast } from '@/components/ToastProvider';
import { formatMoney } from '@/lib/formatMoney';
import { RoomForm } from './RoomForm';
import { EMPTY_ROOM, formToRoom } from './roomFormRules';
import { useModeratorHotelId } from './useModeratorHotelId';
import styles from './rooms.module.css';

const columns: TableColumn<Room>[] = [
  { id: 'name', header: 'Room', cell: (room) => <Link href={roomHref(room.id)}>{room.name}</Link> },
  { id: 'type', header: 'Type', cell: (room) => room.type },
  { id: 'beds', header: 'Beds', cell: (room) => room.beds },
  { id: 'guests', header: 'Max guests', cell: (room) => room.maxOccupancy },
  { id: 'price', header: 'Price per night', cell: (room) => formatMoney(room.pricePerNightCents, room.currency) },
  { id: 'sale', header: 'Status', cell: (room) => (room.isActive ? 'On sale' : 'Off sale') },
];

/** HTL-03: the rooms of my hotel, and a form to add one. Opening a room manages its availability, blocks and deletion. */
export function RoomsList() {
  const router = useRouter();
  const toast = useToast();
  const { hotelId, loading } = useModeratorHotelId();
  const list = usePaginated<Room>(hotelId ? roomsPath(hotelId) : null);
  const [adding, setAdding] = useState(false);

  async function add(values: Parameters<typeof formToRoom>[0]) {
    if (!hotelId) return;
    const room = await createRoom(hotelId, formToRoom(values));
    toast.success(`Room ${room.name} added. Now set when it can be booked.`);
    await list.revalidate();
    router.push(roomHref(room.id));
  }

  let content;
  if (!hotelId) {
    content = loading ? <Skeleton lines={4} />
      : <Alert variant="error">Your moderator account is not linked to a hotel. Ask an admin to assign one.</Alert>;
  } else if (list.data && list.data.total === 0 && !list.error) {
    content = adding ? null : (
      <EmptyState icon="🛏️" title="No rooms yet" description="Add your first room, then set the dates when it can be booked."
        action={{ label: 'Add room', onClick: () => setAdding(true) }} />
    );
  } else {
    content = (
      <>
        <DataTable caption="Rooms" columns={columns} rows={list.items} rowKey={(room) => room.id}
          isLoading={list.isLoading} error={list.error} onRetry={() => void list.revalidate()} emptyTitle="No rooms on this page" />
        {list.data && !list.error ? <Pagination {...list.data} onPageChange={list.setPage} /> : null}
      </>
    );
  }

  return (
    <>
      <Breadcrumbs items={[{ label: 'Hotel', href: '/hotel' }, { label: 'Rooms' }]} />
      <PageHeader title="Rooms" description="Add rooms and open one to set its prices, availability and blocked dates."
        action={hotelId && !adding ? <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>Add room</button> : undefined} />
      {adding ? (
        <div className={styles.addRoom}>
          <Card title="Add a room">
            <RoomForm defaultValues={EMPTY_ROOM} submitLabel="Add room" currency={list.items[0]?.currency}
              onSave={add} onCancel={() => setAdding(false)} />
          </Card>
        </div>
      ) : null}
      {content}
    </>
  );
}
