'use client';

import { useState } from 'react';
import {
  flightBookingSeatMapKey,
  selectFlightBookingSeat,
  type FlightBookingDetails,
  type FlightBookingSeatMap,
  type FlightBookingSeatSelection as SeatSelectionResult,
} from '@/api/flightBookings';
import { useApi } from '@/api/useApi';
import { Alert } from '@/components/Alert';
import { Skeleton } from '@/components/Skeleton';
import { toFriendlyError } from '@/lib/apiError';
import styles from './flight-bookings.module.css';

type BookingSegment = FlightBookingDetails['segments'][number];
type BookingPassenger = FlightBookingDetails['passengers'][number];
type Seat = FlightBookingSeatMap['seats'][number];

interface SeatSelectionProps {
  id: string;
  segments: BookingSegment[];
  passengers: BookingPassenger[];
  seatSelections: NonNullable<FlightBookingDetails['seatSelections']>;
  onSelectionUpdated: (selections: SeatSelectionResult['seatSelections']) => void;
}

interface FlightSeatMapProps {
  id: string;
  segment: BookingSegment;
  segmentIndex: number;
  passengers: BookingPassenger[];
  seatSelections: SeatSelectionProps['seatSelections'];
  onSelectionUpdated: SeatSelectionProps['onSelectionUpdated'];
}

function FlightSeatMap({
  id,
  segment,
  segmentIndex,
  passengers,
  seatSelections,
  onSelectionUpdated,
}: FlightSeatMapProps) {
  const [selectedPassengerIndex, setSelectedPassengerIndex] = useState(() => (
    passengers.findIndex((passenger) => passenger.passengerType !== 'INFANT')
  ));
  const [isSaving, setIsSaving] = useState(false);
  const [selectionError, setSelectionError] = useState<ReturnType<typeof toFriendlyError> | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [currentSelections, setCurrentSelections] = useState(seatSelections);
  const seatMap = useApi<FlightBookingSeatMap>(
    flightBookingSeatMapKey(id, { flightId: segment.flightId }),
  );
  const selectedPassenger = passengers[selectedPassengerIndex];
  const assignedSeat = currentSelections.find(
    (selection) =>
      selection.flightId === segment.flightId &&
      selection.passengerIndex === selectedPassengerIndex,
  )?.seat;

  async function chooseSeat(seat: string) {
    if (!selectedPassenger || isSaving) return;
    setIsSaving(true);
    setSelectionError(null);
    setSuccessMessage(null);
    try {
      const result = await selectFlightBookingSeat(id, {
        seat,
        passengerIndex: selectedPassengerIndex,
        flightId: segment.flightId,
      });
      setCurrentSelections(result.seatSelections);
      onSelectionUpdated(result.seatSelections);
      if (seatMap.data) {
        const updatedSeats = seatMap.data.seats.map((entry) => {
          if (entry.seat === seat) return { ...entry, status: 'YOURS' as const };
          if (entry.seat === assignedSeat) return { ...entry, status: 'FREE' as const };
          return entry;
        });
        void seatMap.mutate({ ...seatMap.data, seats: updatedSeats }, { revalidate: false });
      }
      setSuccessMessage(`${seat} selected for ${selectedPassenger.fullName}.`);
    } catch (error) {
      setSelectionError(toFriendlyError(error));
    } finally {
      setIsSaving(false);
    }
  }

  function seatLabel(seat: Seat): string {
    if (seat.status === 'TAKEN') return `Seat ${seat.seat}, taken`;
    if (seat.status === 'YOURS') {
      return seat.seat === assignedSeat
        ? `Seat ${seat.seat}, selected for ${selectedPassenger?.fullName ?? 'a passenger'}`
        : `Seat ${seat.seat}, assigned to another passenger on this booking`;
    }
    return `Seat ${seat.seat}, free${selectedPassenger ? `. Choose for ${selectedPassenger.fullName}` : ''}`;
  }

  function isSeatDisabled(seat: Seat): boolean {
    return isSaving || seat.status !== 'FREE' || !selectedPassenger;
  }

  return (
    <section className={styles.seatFlight} aria-labelledby={`seat-flight-${segmentIndex}`}>
      <div className={styles.seatFlightHeader}>
        <h3 id={`seat-flight-${segmentIndex}`}>
          {segmentIndex === 0 ? 'Outbound' : segmentIndex === 1 ? 'Return' : `Flight ${segmentIndex + 1}`}
        </h3>
        <span>{segment.flight.flightNumber}</span>
      </div>

      <label className="field">
        <span>Choose a passenger</span>
        <select
          value={selectedPassengerIndex < 0 ? '' : selectedPassengerIndex}
          onChange={(event) => {
            setSelectedPassengerIndex(Number(event.currentTarget.value));
            setSelectionError(null);
            setSuccessMessage(null);
          }}
          disabled={passengers.every((passenger) => passenger.passengerType === 'INFANT')}
        >
          {passengers.map((passenger, passengerIndex) => (
            <option
              key={`${passenger.fullName}:${passengerIndex}`}
              value={passengerIndex}
              disabled={passenger.passengerType === 'INFANT'}
            >
              {passenger.fullName} ({passenger.passengerType.toLowerCase()})
            </option>
          ))}
        </select>
      </label>

      {seatMap.isLoading ? (
        <div aria-busy="true" aria-label="Seat map">
          <Skeleton lines={4} />
        </div>
      ) : null}

      {seatMap.error ? (
        <Alert
          variant="error"
          title="We couldn’t load the seat map"
          hint={toFriendlyError(seatMap.error).hint}
          onRetry={() => void seatMap.mutate()}
          retryLabel="Refresh seat map"
        >
          {toFriendlyError(seatMap.error).message}
        </Alert>
      ) : null}

      {selectionError ? (
        <Alert
          variant="error"
          title="We couldn’t select that seat"
          hint={selectionError.hint}
          onRetry={() => {
            setSelectionError(null);
            void seatMap.mutate();
          }}
          retryLabel="Refresh seat map"
        >
          {selectionError.message}
        </Alert>
      ) : null}

      {successMessage ? <p className={styles.seatSuccess} role="status">{successMessage}</p> : null}

      {seatMap.data ? (
        <>
          {seatMap.data.seats.length === 0 ? (
            <p className={styles.muted}>No seats are available in this cabin.</p>
          ) : (
            <>
              <ul className={styles.seatLegend} aria-label="Seat availability">
                <li><span className={`${styles.seatLegendSwatch} ${styles.seatFree}`} />Free</li>
                <li><span className={`${styles.seatLegendSwatch} ${styles.seatTaken}`} />Taken</li>
                <li><span className={`${styles.seatLegendSwatch} ${styles.seatYours}`} />On your booking</li>
              </ul>
              <div className={styles.seatGrid} aria-label={`${segment.flight.flightNumber} seat map`}>
                {seatMap.data.seats.map((seat) => (
                  <button
                    className={`${styles.seat} ${
                      seat.status === 'FREE'
                        ? styles.seatFree
                        : seat.status === 'TAKEN'
                          ? styles.seatTaken
                          : styles.seatYours
                    }`}
                    type="button"
                    key={seat.seat}
                    aria-label={seatLabel(seat)}
                    aria-pressed={seat.seat === assignedSeat}
                    disabled={isSeatDisabled(seat)}
                    onClick={() => void chooseSeat(seat.seat)}
                  >
                    {seat.seat}
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      ) : null}
    </section>
  );
}

export function FlightBookingSeatSelection({
  id,
  segments,
  passengers,
  seatSelections,
  onSelectionUpdated,
}: SeatSelectionProps) {
  const selectablePassengers = passengers.filter((passenger) => passenger.passengerType !== 'INFANT');

  return (
    <section className={`card ${styles.bookingCard}`} aria-labelledby="seat-selection-title">
      <h2 id="seat-selection-title">Choose your seats</h2>
      {passengers.length === 0 ? (
        <p className={styles.muted}>Seat selection is unavailable because passenger details are missing.</p>
      ) : selectablePassengers.length === 0 ? (
        <p className={styles.muted}>Infants do not occupy seats, so no seat selection is needed.</p>
      ) : segments.length === 0 ? (
        <p className={styles.muted}>Flight details are unavailable, so seats cannot be selected.</p>
      ) : (
        <div className={styles.seatFlights}>
          {segments.map((segment, segmentIndex) => (
            <FlightSeatMap
              key={segment.flightId}
              id={id}
              segment={segment}
              segmentIndex={segmentIndex}
              passengers={passengers}
              seatSelections={seatSelections}
              onSelectionUpdated={onSelectionUpdated}
            />
          ))}
        </div>
      )}
    </section>
  );
}
