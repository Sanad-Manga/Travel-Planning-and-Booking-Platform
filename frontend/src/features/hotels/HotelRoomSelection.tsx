'use client';

import Link from 'next/link';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { availableHotelRoomsKey, createHotelBooking, type AvailableHotelRoom } from '@/api/hotels';
import { usePaginated } from '@/api/usePaginated';
import { withQuery, type Page } from '@/api/types';
import { Alert } from '@/components/Alert';
import { EmptyState } from '@/components/EmptyState';
import { Pagination } from '@/components/Pagination';
import { Skeleton } from '@/components/Skeleton';
import { formatMoney } from '@/lib/formatMoney';
import { toFriendlyError } from '@/lib/apiError';
import styles from './hotel-details.module.css';

interface RoomOccupants {
  adults: number;
  children: number;
}

interface SelectedRoom extends RoomOccupants {
  totalCents: number;
  currency: string;
}

type RoomField = keyof RoomOccupants | 'roomId';

function isIndexedRoomField(field: string): boolean {
  return /^rooms(?:\.\d+|\[\d+\])\.(?:roomId|adults|children)$/.test(field);
}

function indexedRoomFieldError(
  fieldErrors: Record<string, string>,
  index: number,
  field: RoomField,
): string | undefined {
  return fieldErrors[`rooms.${index}.${field}`] ?? fieldErrors[`rooms[${index}].${field}`];
}

export function HotelRoomSelection({
  hotelId,
  checkIn,
  checkOut,
  initialRooms,
  onFieldErrors,
  mode = 'booking',
}: {
  hotelId: string;
  checkIn: string;
  checkOut: string;
  initialRooms?: Page<AvailableHotelRoom>;
  mode?: 'preview' | 'booking';
  /** Booking 400s name the field that failed; the page shows the date ones under the date inputs. */
  onFieldErrors?: (errors: Record<string, string>) => void;
}) {
  const router = useRouter();
  const list = usePaginated<AvailableHotelRoom>(
    availableHotelRoomsKey(hotelId),
    { checkIn, checkOut },
    initialRooms,
  );
  const [selected, setSelected] = useState<Record<string, SelectedRoom>>({});
  const [bookingError, setBookingError] = useState<ReturnType<typeof toFriendlyError>>();
  const [isBooking, setIsBooking] = useState(false);
  const selectedRooms = Object.entries(selected);
  const selectedAdults = selectedRooms.reduce((total, [, occupants]) => total + occupants.adults, 0);
  const selectedChildren = selectedRooms.reduce((total, [, occupants]) => total + occupants.children, 0);
  const selectedTotalCents = selectedRooms.reduce((total, [, room]) => total + room.totalCents, 0);
  const selectedCurrency = selectedRooms[0]?.[1].currency;
  const nonDateFieldErrors = Object.entries(bookingError?.fieldErrors ?? {})
    .filter(([field]) => field !== 'checkIn' && field !== 'checkOut' && !isIndexedRoomField(field));
  const canBook =
    selectedRooms.length > 0 &&
    selectedAdults > 0 &&
    selectedRooms.every(([, occupants]) => occupants.adults + occupants.children > 0);

  function clearBookingError() {
    setBookingError(undefined);
    onFieldErrors?.({});
  }

  function toggleRoom(room: AvailableHotelRoom, checked: boolean) {
    clearBookingError();
    setSelected((current) => {
      if (!checked) {
        const next = { ...current };
        delete next[room.roomId];
        return next;
      }
      return {
        ...current,
        [room.roomId]: {
          adults: 1,
          children: 0,
          totalCents: room.totalCents,
          currency: room.currency,
        },
      };
    });
  }

  function setOccupants(room: AvailableHotelRoom, field: keyof RoomOccupants, value: number) {
    if (!Number.isInteger(value) || value < 0 || value > room.maxOccupancy) return;
    clearBookingError();
    setSelected((current) => {
      const currentOccupants = current[room.roomId];
      if (!currentOccupants) return current;
      const next = { ...currentOccupants, [field]: value };
      if (next.adults + next.children > room.maxOccupancy) return current;
      return { ...current, [room.roomId]: next };
    });
  }

  async function bookSelectedRooms() {
    if (!canBook) return;
    setIsBooking(true);
    setBookingError(undefined);
    onFieldErrors?.({});
    try {
      const booking = await createHotelBooking({
        checkIn,
        checkOut,
        rooms: selectedRooms.map(([roomId, occupants]) => ({
          roomId,
          adults: occupants.adults,
          children: occupants.children,
        })),
      });
      router.push(`/checkout/hotel/${encodeURIComponent(booking.id)}`);
    } catch (error) {
      const friendly = toFriendlyError(error);
      setBookingError(friendly);
      onFieldErrors?.(friendly.fieldErrors);
      if (friendly.status === 409) void list.revalidate();
    } finally {
      setIsBooking(false);
    }
  }

  if (list.error && !list.data) {
    const friendly = toFriendlyError(list.error);
    return (
      <Alert
        variant="error"
        title="We couldn’t load the available rooms"
        hint={friendly.hint}
        onRetry={friendly.retryable ? () => void list.revalidate() : undefined}
      >
        {friendly.message}
      </Alert>
    );
  }

  if (!list.data && list.isLoading) {
    return (
      <div className={styles.roomGrid} aria-busy="true" aria-label="Available rooms">
        <Skeleton lines={4} />
        <Skeleton lines={4} />
      </div>
    );
  }

  if (!list.data) return null;

  if (list.data.total === 0) {
    return (
      <EmptyState
        title="No rooms are free for these dates"
        description="Try different dates or check back later."
      />
    );
  }

  return (
    <div className={styles.roomSelection}>
      {list.error ? (
        <Alert
          variant="error"
          title="These rooms may be out of date"
          hint={toFriendlyError(list.error).hint}
          onRetry={toFriendlyError(list.error).retryable ? () => void list.revalidate() : undefined}
        >
          {toFriendlyError(list.error).message}
        </Alert>
      ) : null}

      <div className={styles.roomGrid}>
        {list.items.map((room) => {
          const occupants = selected[room.roomId];
          const selectionIndex = selectedRooms.findIndex(([roomId]) => roomId === room.roomId);
          const roomErrors = selectionIndex < 0 ? {} : bookingError?.fieldErrors ?? {};
          const roomIdError = selectionIndex < 0 ? undefined : indexedRoomFieldError(roomErrors, selectionIndex, 'roomId');
          const adultsError = selectionIndex < 0 ? undefined : indexedRoomFieldError(roomErrors, selectionIndex, 'adults');
          const childrenError = selectionIndex < 0 ? undefined : indexedRoomFieldError(roomErrors, selectionIndex, 'children');
          return (
            <article className={`card ${styles.roomCard}`} key={room.roomId}>
              <div className={styles.roomHeading}>
                <div>
                  <h3>{room.type} room {room.name}</h3>
                  <p className={styles.muted}>
                    {room.beds} {room.beds === 1 ? 'bed' : 'beds'} · Up to {room.maxOccupancy} guests
                  </p>
                </div>
                {mode === 'booking' ? (
                  <label className={styles.roomCheckbox}>
                    <input
                      type="checkbox"
                      checked={Boolean(occupants)}
                      onChange={(event) => toggleRoom(room, event.currentTarget.checked)}
                      aria-label={`Select room ${room.name}`}
                      aria-invalid={roomIdError ? true : undefined}
                      aria-describedby={roomIdError ? `room-${room.roomId}-error` : undefined}
                      disabled={isBooking}
                    />
                    <span>Select</span>
                  </label>
                ) : null}
                {roomIdError ? (
                  <p id={`room-${room.roomId}-error`} className="field-error" role="alert">{roomIdError}</p>
                ) : null}
              </div>

              <dl className={styles.roomPrices}>
                <div>
                  <dt>Per night</dt>
                  <dd>{formatMoney(room.pricePerNightCents, room.currency)}</dd>
                </div>
                <div>
                  <dt>Total for {room.nights} {room.nights === 1 ? 'night' : 'nights'}</dt>
                  <dd>{formatMoney(room.totalCents, room.currency)}</dd>
                </div>
              </dl>

              {mode === 'booking' && occupants ? (
                <div className={styles.occupants}>
                  <label>
                    Adults in room {room.name}
                    <select
                      value={occupants.adults}
                      onChange={(event) => setOccupants(room, 'adults', Number(event.currentTarget.value))}
                      disabled={isBooking}
                      aria-invalid={adultsError ? true : undefined}
                      aria-describedby={adultsError ? `room-${room.roomId}-adults-error` : undefined}
                    >
                      {Array.from({ length: room.maxOccupancy - occupants.children + 1 }, (_, index) => (
                        <option value={index} key={index}>{index}</option>
                      ))}
                    </select>
                    {adultsError ? (
                      <p id={`room-${room.roomId}-adults-error`} className="field-error" role="alert">{adultsError}</p>
                    ) : null}
                  </label>
                  <label>
                    Children (ages 0-17) in room {room.name}
                    <select
                      value={occupants.children}
                      onChange={(event) => setOccupants(room, 'children', Number(event.currentTarget.value))}
                      disabled={isBooking}
                      aria-invalid={childrenError ? true : undefined}
                      aria-describedby={childrenError ? `room-${room.roomId}-children-error` : undefined}
                    >
                      {Array.from({ length: room.maxOccupancy - occupants.adults + 1 }, (_, index) => (
                        <option value={index} key={index}>{index}</option>
                      ))}
                    </select>
                    {childrenError ? (
                      <p id={`room-${room.roomId}-children-error`} className="field-error" role="alert">{childrenError}</p>
                    ) : null}
                  </label>
                </div>
              ) : null}
            </article>
          );
        })}
      </div>

      {list.data.totalPages > 1 ? <Pagination {...list.data} onPageChange={list.setPage} /> : null}

      {mode === 'preview' ? (
        <section className={`card ${styles.bookingPanel}`}>
          <p>Choose rooms and assign guests for your stay.</p>
          <Link
            className="btn btn-primary"
            href={withQuery(`/hotels/${encodeURIComponent(hotelId)}/book`, { checkIn, checkOut })}
          >
            Choose rooms and guests
          </Link>
        </section>
      ) : null}

      {mode === 'booking' && selectedRooms.length > 0 ? (
        <section className={`card ${styles.bookingPanel}`} aria-labelledby="selected-rooms-title">
          <h3 id="selected-rooms-title">Your room selection</h3>
          <p>
            {selectedRooms.length} {selectedRooms.length === 1 ? 'room' : 'rooms'} · {selectedAdults}{' '}
            {selectedAdults === 1 ? 'adult' : 'adults'} · {selectedChildren}{' '}
            {selectedChildren === 1 ? 'child' : 'children'}
          </p>
          {selectedCurrency ? (
            <p>Total for stay: <strong>{formatMoney(selectedTotalCents, selectedCurrency)}</strong></p>
          ) : null}
          {!canBook ? <p className={styles.formHint}>Assign at least one guest to each room and include an adult.</p> : null}
          <p className={styles.formHint}>Confirming starts a 10-minute hold on all selected rooms. The countdown appears at checkout.</p>
          {bookingError && nonDateFieldErrors.length > 0 ? (
            <Alert variant="error" title="We couldn’t start your booking" hint={bookingError.hint}>
              <p>{bookingError.message}</p>
              <ul>
                {nonDateFieldErrors.map(([field, message]) => <li key={field}>{message}</li>)}
              </ul>
            </Alert>
          ) : null}
          {bookingError && Object.keys(bookingError.fieldErrors).length === 0 ? (
            <Alert
              variant="error"
              title="We couldn’t start your booking"
              hint={bookingError.hint}
              onRetry={bookingError.retryable ? () => void bookSelectedRooms() : undefined}
            >
              {bookingError.message}
            </Alert>
          ) : null}
          <button type="button" className="btn btn-primary" disabled={!canBook || isBooking} onClick={() => void bookSelectedRooms()}>
            {isBooking ? 'Starting your 10-minute hold…' : 'Confirm rooms and continue'}
          </button>
        </section>
      ) : null}
    </div>
  );
}
