'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import {
  addAvailability, blockDates, changeAvailability, deleteRoom, roomKey, setRoomOnSale, updateRoom,
  type DateRange, type RoomDetails,
} from '@/api/rooms';
import { useApi } from '@/api/useApi';
import { Alert } from '@/components/Alert';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { Card } from '@/components/Card';
import { useConfirm } from '@/components/ConfirmProvider';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { useToast } from '@/components/ToastProvider';
import { ApiError } from '@/lib/api';
import { toFriendlyError } from '@/lib/apiError';
import { formatInZone } from '@/lib/formatInZone';
import { formatMoney } from '@/lib/formatMoney';
import { DateRangeForm } from './DateRangeForm';
import { RoomForm } from './RoomForm';
import { formToRoom, roomToForm } from './roomFormRules';
import { useModeratorHotelId } from './useModeratorHotelId';
import styles from './rooms.module.css';

/** "2027-03-01" as "1 Mar 2027". Date-only values have no time zone, so they are read as UTC and shown as UTC. */
const day = (date: string) => formatInZone(`${date}T00:00:00.000Z`, 'UTC', { dateOnly: true });

/** HTL-03..06: one room of my hotel: edit it, set when it can be booked, block dates, take it off sale or delete it. */
export function RoomDetail({ roomId }: { roomId: string }) {
  const { hotelId, loading } = useModeratorHotelId();
  const { data: room, error, isLoading, mutate } = useApi<RoomDetails>(hotelId ? roomKey(hotelId, roomId) : null);

  let content;
  if (!hotelId) {
    content = loading ? <Skeleton lines={6} />
      : <Alert variant="error">Your moderator account is not linked to a hotel. Ask an admin to assign one.</Alert>;
  } else if (error?.statusCode === 404) {
    content = <EmptyState title="Room not found" description="It may have been deleted, or it belongs to another hotel."
      action={{ label: 'Back to rooms', href: '/hotel/rooms' }} />;
  } else if (error) {
    const friendly = toFriendlyError(error);
    content = <Alert variant="error" hint={friendly.hint} onRetry={() => void mutate()}>{friendly.message}</Alert>;
  } else if (isLoading || !room) {
    content = <Skeleton lines={6} />;
  } else {
    content = <RoomSections hotelId={hotelId} room={room} reload={async () => { await mutate(); }} />;
  }

  return (
    <>
      <Breadcrumbs items={[{ label: 'Hotel', href: '/hotel' }, { label: 'Rooms', href: '/hotel/rooms' }, { label: room ? `Room ${room.name}` : 'Room' }]} />
      <PageHeader title={room ? `Room ${room.name}` : 'Room'}
        description={room ? `${room.type} · ${formatMoney(room.pricePerNightCents, room.currency)} per night · ${room.isActive ? 'On sale' : 'Off sale'}` : undefined} />
      {content}
    </>
  );
}

function RoomSections({ hotelId, room, reload }: { hotelId: string; room: RoomDetails; reload: () => Promise<void> }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [editingRangeId, setEditingRangeId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; offerOffSale: boolean } | null>(null);

  async function saveDetails(values: Parameters<typeof formToRoom>[0]) {
    const { beds, maxOccupancy, pricePerNightCents } = formToRoom(values);
    await updateRoom(hotelId, room.id, { beds, maxOccupancy, pricePerNightCents });
    await reload();
    toast.success('Room saved. Existing bookings keep the price they were made with.');
  }

  async function addRange(range: DateRange) {
    await addAvailability(hotelId, room.id, range);
    await reload();
    toast.success(`Room can be booked from ${day(range.startDate)} to ${day(range.endDate)}.`);
  }

  async function changeRange(rangeId: string, range: DateRange) {
    await changeAvailability(hotelId, room.id, rangeId, range);
    setEditingRangeId(null);
    await reload();
    toast.success('Dates changed.');
  }

  async function block(range: DateRange) {
    await blockDates(hotelId, room.id, range);
    await reload();
    toast.success(`Blocked from ${day(range.startDate)} until ${day(range.endDate)}.`);
  }

  async function switchSale(onSale: boolean) {
    if (!onSale && !(await confirm({
      title: `Take room ${room.name} off sale?`,
      message: 'Guests will not find or book it until you put it back on sale. Existing bookings are not affected.',
      confirmLabel: 'Take off sale',
    }))) return;
    setBusy(true);
    setProblem(null);
    try {
      await setRoomOnSale(hotelId, room.id, onSale);
      await reload();
      toast.success(onSale ? 'Room is back on sale.' : 'Room taken off sale.');
    } catch (error) {
      setProblem({
        message: error instanceof ApiError && error.statusCode === 409
          ? 'This room has a booking or a payment in progress that has not ended yet, so it cannot be taken off sale now.'
          : toFriendlyError(error).message,
        offerOffSale: false,
      });
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!(await confirm({
      title: `Delete room ${room.name}?`,
      message: 'The room and its dates are removed for good. This cannot be undone.',
      confirmLabel: 'Delete room',
      destructive: true,
    }))) return;
    setBusy(true);
    setProblem(null);
    try {
      await deleteRoom(hotelId, room.id);
      toast.success(`Room ${room.name} deleted.`);
      router.replace('/hotel/rooms');
    } catch (error) {
      // HTL-06: a room that was ever reserved cannot be deleted; taking it off sale is the alternative.
      setProblem(error instanceof ApiError && error.statusCode === 409
        ? { message: 'This room has bookings, so it cannot be deleted. You can take it off sale instead.', offerOffSale: room.isActive }
        : { message: toFriendlyError(error).message, offerOffSale: false });
      setBusy(false);
    }
  }

  return (
    <>
      <section className={styles.section}>
        <Card title="Room details">
          <RoomForm key={room.updatedAt} defaultValues={roomToForm(room)} editing submitLabel="Save changes"
            currency={room.currency} onSave={saveDetails} />
        </Card>
      </section>

      <section className={styles.section}>
        <Card title="When it can be booked">
          <p className={styles.muted}>Guests can book the nights from the start date up to the day before the end date (the end date is the check-out day).</p>
          {room.availability.length === 0 ? (
            <p>No dates yet: guests cannot book this room until you add some.</p>
          ) : (
            <ul className={styles.ranges} aria-label="Bookable dates">
              {room.availability.map((range) => (
                <li key={range.id} className={styles.range}>
                  {editingRangeId === range.id ? (
                    <DateRangeForm submitLabel="Save dates" startLabel="From" endLabel="Check-out day" endHint="The last night is the day before."
                      conflictMessage="These dates overlap another range, or a booked night would stop being bookable."
                      defaultValues={{ startDate: range.startDate, endDate: range.endDate }}
                      onSave={(next) => changeRange(range.id, next)} onCancel={() => setEditingRangeId(null)} />
                  ) : (
                    <>
                      <span>{day(range.startDate)} → {day(range.endDate)} <span className={styles.muted}>(check-out)</span></span>
                      <button type="button" className="btn" onClick={() => setEditingRangeId(range.id)}
                        aria-label={`Change dates ${day(range.startDate)} to ${day(range.endDate)}`}>Change</button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
          <h3>Add dates</h3>
          <DateRangeForm submitLabel="Add dates" startLabel="From" endLabel="Check-out day" endHint="The last night is the day before."
            conflictMessage="These dates overlap dates the room already has. Change that range instead." onSave={addRange} />
        </Card>
      </section>

      <section className={styles.section}>
        <Card title="Blocked dates">
          <p className={styles.muted}>Blocked nights cannot be booked, even inside the dates above.</p>
          {room.blockedRanges.length === 0 ? <p>No blocked dates.</p> : (
            <ul className={styles.ranges} aria-label="Blocked dates">
              {room.blockedRanges.map((range) => (
                <li key={range.id} className={styles.range}>
                  {day(range.startDate)} → {day(range.endDate)} <span className={styles.muted}>(bookable again)</span>
                </li>
              ))}
            </ul>
          )}
          <h3>Block dates</h3>
          <DateRangeForm submitLabel="Block dates" startLabel="First blocked night" endLabel="Bookable again on" endHint="This day is not blocked."
            conflictMessage="There is a booking, a payment in progress or another block on those dates." onSave={block} />
        </Card>
      </section>

      <section className={styles.section}>
        <Card title="Sale and deletion">
          {problem ? (
            <Alert variant="error" title="That did not work">
              {problem.message}
              {problem.offerOffSale ? (
                <> <button type="button" className="btn" disabled={busy} onClick={() => void switchSale(false)}>Take off sale</button></>
              ) : null}
            </Alert>
          ) : null}
          <p>This room is <strong>{room.isActive ? 'on sale' : 'off sale'}</strong>.</p>
          <div className={styles.actions}>
            <button type="button" className="btn" disabled={busy} onClick={() => void switchSale(!room.isActive)}>
              {room.isActive ? 'Take off sale' : 'Put back on sale'}
            </button>
            <button type="button" className="btn btn-danger" disabled={busy} onClick={() => void remove()}>Delete room</button>
          </div>
        </Card>
      </section>
    </>
  );
}
