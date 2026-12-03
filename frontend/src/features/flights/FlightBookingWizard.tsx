'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type ChangeEvent, type FormEvent } from 'react';
import { createFlightBooking } from '@/api/flightBookings';
import { flightDetailsKey, type FlightCabinClass, type FlightDetails } from '@/api/flights';
import { useApi } from '@/api/useApi';
import { Alert } from '@/components/Alert';
import { useAuth } from '@/components/AuthProvider';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { Card } from '@/components/Card';
import { EmptyState } from '@/components/EmptyState';
import { FormActions } from '@/components/FormActions';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { TextField } from '@/components/TextField';
import { toFriendlyError, type FriendlyError } from '@/lib/apiError';
import { formatInZone } from '@/lib/formatInZone';
import { formatMoney } from '@/lib/formatMoney';
import {
  WIZARD_STEPS,
  baggageFeeCents,
  baggageLimits,
  buildBookingBody,
  emptyPassenger,
  emptyPassengers,
  estimatedTotalCents,
  isEmailNotVerified,
  localDepartureDate,
  passengerCounts,
  passengerTypeFor,
  passengerTypeLabel,
  segmentBaggage,
  segmentFareTotalCents,
  stepForErrors,
  toBookingPassengers,
  totalBagCount,
  validateBaggage,
  validatePassengerDetails,
  type BaggageLimits,
  type PassengerDraft,
  type WizardErrors,
} from './bookingWizard';
import { CABIN_LABELS, MAX_PASSENGERS, formatDuration } from './searchParams';
import { CABIN_LABELS, formatDuration } from './searchParams';

export interface FlightBookingWizardProps {
  /** The outbound flight in the address bar (`/flights/<id>/book`). */
  id: string;
  /** The cabin chosen on the flight page; null means the link was incomplete. */
  cabinClass: FlightCabinClass | null;
  /** Travellers carried from the search; one form per person. */
  passengers: number;
  /** The return leg of a round trip, when the search chose one. */
  returnId?: string;
  returnCabinClass?: FlightCabinClass | null;
  /** Loaded on the server; when absent the client loads the same public endpoint. */
  initialFlight?: FlightDetails;
  /** Only used by tests; the page loads the return leg in the browser. */
  initialReturnFlight?: FlightDetails;
}

type Step = 1 | 2 | 3;

function flightTitle(flight: FlightDetails): string {
  return `${flight.airline.name} ${flight.flightNumber}`;
}

function VerifyEmailWarning({ email }: { email?: string }) {
  return (
    <Alert
      variant="warning"
      title="Verify your email before booking"
      hint={`Open the verification link we sent to ${email ?? 'your email'}, then come back to this page. You can send a new link from the banner at the top of the page.`}
    >
      <p>
        Seats can only be held for a verified traveller. <Link href="/verify-email">Verify your email</Link>.
      </p>
    </Alert>
  );
}

function StepList({ step }: { step: Step }) {
  return (
    <ol className="booking-steps" aria-label="Booking steps">
      {WIZARD_STEPS.map((label, index) => {
        const number = (index + 1) as Step;
        return (
          <li
            key={label}
            className={['booking-step', number === step ? 'booking-step-current' : '', number < step ? 'booking-step-done' : '']
              .filter(Boolean)
              .join(' ')}
            aria-current={number === step ? 'step' : undefined}
          >
            <span className="booking-step-number" aria-hidden="true">
              {number}
            </span>
            <span>{label}</span>
          </li>
        );
      })}
    </ol>
  );
}

function FlightLine({ flight, cabinClass }: { flight: FlightDetails; cabinClass: FlightCabinClass }) {
  const cabin = flight.cabins.find((candidate) => candidate.cabinClass === cabinClass);
  return (
    <div className="booking-flight">
      <p className="flight-route" aria-label={`${flight.departureAirport.iataCode} to ${flight.arrivalAirport.iataCode}`}>
        <span>{flight.departureAirport.iataCode}</span>
        <span aria-hidden="true">&#8594;</span>
        <span>{flight.arrivalAirport.iataCode}</span>
      </p>
      <p className="booking-flight-name">
        {flightTitle(flight)} · {CABIN_LABELS[cabinClass]}
      </p>
      <p className="booking-flight-times">
        <time dateTime={flight.departureAt}>
          {formatInZone(flight.departureAt, flight.departureAirport.timeZone, { showZone: true })}
        </time>{' '}
        →{' '}
        <time dateTime={flight.arrivalAt}>
          {formatInZone(flight.arrivalAt, flight.arrivalAirport.timeZone, { showZone: true })}
        </time>
      </p>
      <p className="field-hint">
        {formatDuration(flight.departureAt, flight.arrivalAt)}
        {cabin ? ` · ${formatMoney(cabin.priceCents, flight.currency)} per adult or child` : ''}
      </p>
    </div>
  );
}

/**
 * FLT-19 / FLT-21 / FLT-22: the three-step booking wizard. Passenger details and optional extra
 * baggage are collected first, the summary shows the flight, travellers, bags and total, and
 * confirming calls POST /api/flight-bookings, which atomically holds the seats for ten minutes and
 * returns the booking id the checkout page needs.
 */
export function FlightBookingWizard({
  id,
  cabinClass,
  passengers,
  returnId,
  returnCabinClass,
  initialFlight,
  initialReturnFlight,
}: FlightBookingWizardProps) {
  const router = useRouter();
  const { user } = useAuth();
  const detail = useApi<FlightDetails>(
    flightDetailsKey(id),
    initialFlight ? { fallbackData: initialFlight, revalidateOnMount: false } : undefined,
  );
  const returnDetail = useApi<FlightDetails>(
    returnId ? flightDetailsKey(returnId) : null,
    initialReturnFlight ? { fallbackData: initialReturnFlight, revalidateOnMount: false } : undefined,
  );

  const flight = detail.data;
  const returnFlight = returnDetail.data;
  const [step, setStep] = useState<Step>(1);
  const [drafts, setDrafts] = useState<PassengerDraft[]>(() => emptyPassengers(passengers));
  const [errors, setErrors] = useState<WizardErrors>({});
  const [problem, setProblem] = useState<FriendlyError | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [serverUnverified, setServerUnverified] = useState(false);

  const friendly = detail.error ? toFriendlyError(detail.error) : null;
  const returnFriendly = returnDetail.error ? toFriendlyError(returnDetail.error) : null;
  const notFound = friendly?.status === 404;

  const outboundCabin = flight && cabinClass ? flight.cabins.find((cabin) => cabin.cabinClass === cabinClass) ?? null : null;
  const returnCabin =
    returnFlight && returnCabinClass
      ? returnFlight.cabins.find((cabin) => cabin.cabinClass === returnCabinClass) ?? null
      : null;
  const roundTrip = Boolean(returnId && returnCabinClass);

  const outboundBaggage = flight && cabinClass ? segmentBaggage(flight, cabinClass) : null;
  const returnBaggage = returnFlight && returnCabinClass ? segmentBaggage(returnFlight, returnCabinClass) : null;
  const limits: BaggageLimits = baggageLimits(
    [outboundBaggage, ...(roundTrip ? [returnBaggage] : [])].filter((segment): segment is NonNullable<typeof segment> => segment !== null),
  );

  const outboundDate = flight ? localDepartureDate(flight.departureLocal) : '';
  const counts = passengerCounts(drafts, outboundDate);
  const bags = totalBagCount(drafts);
  const bagFee = baggageFeeCents(drafts, limits);
  const fares = [outboundCabin?.priceCents, ...(roundTrip ? [returnCabin?.priceCents] : [])].filter(
    (fare): fare is number => typeof fare === 'number',
  );
  const fareTotal = fares.reduce((total, fare) => total + segmentFareTotalCents(fare, counts), 0);
  const totalCents = estimatedTotalCents(fares, counts, bagFee);
  const unverified = user?.emailVerified === false || serverUnverified;

  /** Add or remove a traveller here, so the party size is not fixed by the link that opened the page. */
  function addPassenger() {
    setDrafts((current) => (current.length >= MAX_PASSENGERS ? current : [...current, emptyPassenger()]));
    setErrors({});
    setProblem(null);
  }

  function removePassenger(index: number) {
    setDrafts((current) => (current.length <= 1 ? current : current.filter((_draft, draftIndex) => draftIndex !== index)));
    setErrors({});
    setProblem(null);
  }

  function setPassenger(index: number, field: keyof Omit<PassengerDraft, 'bagWeights'>, value: string) {
    setDrafts((current) =>
      current.map((draft, draftIndex) => (draftIndex === index ? { ...draft, [field]: value } : draft)),
    );
  }

  function setBagWeight(passengerIndex: number, bagIndex: number, value: string) {
    setDrafts((current) =>
      current.map((draft, draftIndex) => {
        if (draftIndex !== passengerIndex) return draft;
        const bagWeights = draft.bagWeights.map((weight, index) => (index === bagIndex ? value : weight));
        return { ...draft, bagWeights };
      }),
    );
  }

  function addBag(passengerIndex: number) {
    setDrafts((current) =>
      current.map((draft, draftIndex) =>
        draftIndex === passengerIndex && draft.bagWeights.length < limits.maxExtraBags
          ? { ...draft, bagWeights: [...draft.bagWeights, ''] }
          : draft,
      ),
    );
  }

  function removeBag(passengerIndex: number, bagIndex: number) {
    setDrafts((current) =>
      current.map((draft, draftIndex) =>
        draftIndex === passengerIndex
          ? { ...draft, bagWeights: draft.bagWeights.filter((_weight, index) => index !== bagIndex) }
          : draft,
      ),
    );
  }

  function continueFromDetails(event: FormEvent) {
    event.preventDefault();
    const found = validatePassengerDetails(drafts, outboundDate);
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length > 0) return;
    setStep(2);
  }

  function continueFromBaggage(event: FormEvent) {
    event.preventDefault();
    const found = validateBaggage(drafts, limits);
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length > 0) return;
    setStep(3);
  }

  async function confirm() {
    if (!flight || !cabinClass || !outboundCabin) return;
    if (roundTrip && !returnCabin) return;
    setSubmitting(true);
    setProblem(null);
    setErrors({});
    try {
      const booking = await createFlightBooking(
        buildBookingBody(
          {
            outboundId: flight.id,
            cabinClass,
            ...(roundTrip && returnId && returnCabinClass ? { returnId, returnCabinClass } : {}),
          },
          toBookingPassengers(drafts),
        ),
      );
      router.push(`/checkout/flight/${encodeURIComponent(booking.id)}`);
    } catch (error) {
      if (isEmailNotVerified(error)) {
        setServerUnverified(true);
        setProblem({
          message: 'Verify your email before booking.',
          hint: 'Open the verification link we sent you, then come back to this page.',
          fieldErrors: {},
          retryable: false,
          status: 403,
        });
        return;
      }
      const failure = toFriendlyError(error);
      setErrors(failure.fieldErrors);
      setProblem(failure);
      const target = stepForErrors(failure.fieldErrors);
      if (target) setStep(target);
    } finally {
      setSubmitting(false);
    }
  }

  if (!flight && detail.isLoading) {
    return (
      <div className="booking-loading" aria-busy="true" aria-label="Booking">
        <Skeleton lines={5} />
        <Skeleton lines={4} />
      </div>
    );
  }

  if (!flight && notFound) {
    return (
      <EmptyState
        title="Flight not found"
        description="This flight may have been removed, or the link is wrong. Search again to find another flight."
        action={{ label: 'Search flights', href: '/flights' }}
      />
    );
  }

  if (!flight) {
    return (
      <Alert
        variant="error"
        title="We couldn’t load this flight"
        hint={friendly?.hint}
        onRetry={friendly?.retryable ? () => void detail.mutate() : undefined}
      >
        {friendly?.message ?? 'Please try again.'}
      </Alert>
    );
  }

  if (!cabinClass || !outboundCabin) {
    return (
      <>
        <Alert variant="error" title="This booking link is incomplete" hint="Choose a cabin on the flight page first.">
          <p>The booking wizard needs a flight and a cabin.</p>
        </Alert>
        <p>
          <Link className="btn btn-primary" href={`/flights/${encodeURIComponent(id)}`}>
            Back to the flight
          </Link>
        </p>
      </>
    );
  }

  if (roundTrip && returnDetail.isLoading && !returnFlight) {
    return (
      <div className="booking-loading" aria-busy="true" aria-label="Loading the return flight">
        <Skeleton lines={4} />
      </div>
    );
  }

  if (roundTrip && !returnFlight) {
    return (
      <Alert
        variant="error"
        title="We couldn’t load the return flight"
        hint={returnFriendly?.hint}
        onRetry={returnFriendly?.retryable ? () => void returnDetail.mutate() : undefined}
      >
        {returnFriendly?.message ?? 'Please try again.'}
      </Alert>
    );
  }

  if (roundTrip && !returnCabin) {
    return (
      <>
        <Alert variant="error" title="This booking link is incomplete" hint="Choose a return cabin on the flight page first.">
          <p>The return leg of this trip is missing its cabin.</p>
        </Alert>
        <p>
          <Link className="btn btn-primary" href={`/flights/${encodeURIComponent(id)}`}>
            Back to the flight
          </Link>
        </p>
      </>
    );
  }

  const baggageText = limits.offered
    ? `${formatMoney(limits.pricePerBagCents, limits.currency)} per extra bag, per passenger${
        roundTrip ? ', for the round trip' : ''
      }. Up to ${limits.maxExtraBags} ${limits.maxExtraBags === 1 ? 'bag' : 'bags'} and ${limits.maxBagWeightKg} kg per bag.`
    : 'This airline does not offer extra bags on this trip.';

  return (
    <>
      <Breadcrumbs
        items={[
          { label: 'Home', href: '/' },
          { label: 'Flights', href: '/flights' },
          { label: flightTitle(flight), href: `/flights/${encodeURIComponent(id)}` },
          { label: 'Book' },
        ]}
      />
      <PageHeader
        title="Book your flight"
        description={`${flight.departureAirport.iataCode} to ${flight.arrivalAirport.iataCode} · ${CABIN_LABELS[cabinClass]}${
          roundTrip && returnFlight && returnCabinClass ? ' · round trip' : ''
        }`}
      />
      <StepList step={step} />
      {unverified ? <VerifyEmailWarning email={user?.email} /> : null}

      {step === 1 ? (
        <form onSubmit={continueFromDetails} noValidate>
          <p className="field-hint">
            Enter every traveller exactly as shown on their passport or ID. The date of birth sets the fare type on
            the departure date.
          </p>
          <div className="booking-party">
            <p className="field-hint" role="status">
              {drafts.length} of {MAX_PASSENGERS} travellers
            </p>
            <button
              type="button"
              className="btn btn-sm"
              onClick={addPassenger}
              disabled={drafts.length >= MAX_PASSENGERS}
            >
              Add passenger
            </button>
          </div>
          {errors.passengers ? <Alert variant="error">{errors.passengers}</Alert> : null}
          {drafts.map((draft, index) => {
            const type = passengerTypeFor(draft.dateOfBirth.trim(), outboundDate);
            return (
              <Card key={index} title={`Passenger ${index + 1}`}>
                <div className="booking-passenger-grid">
                  <TextField
                    label="Full name"
                    value={draft.fullName}
                    onChange={(event: ChangeEvent<HTMLInputElement>) => setPassenger(index, 'fullName', event.target.value)}
                    error={errors[`passengers.${index}.fullName`]}
                    autoComplete={index === 0 ? 'name' : 'off'}
                    maxLength={200}
                    required
                  />
                  <TextField
                    label="Date of birth"
                    type="date"
                    value={draft.dateOfBirth}
                    onChange={(event: ChangeEvent<HTMLInputElement>) =>
                      setPassenger(index, 'dateOfBirth', event.target.value)
                    }
                    error={errors[`passengers.${index}.dateOfBirth`]}
                    hint="Adult 12+, child 2–11, infant under 2 on the departure date."
                    max={outboundDate || undefined}
                    required
                  />
                  <TextField
                    label="Passport or ID number"
                    value={draft.passportOrIdNumber}
                    onChange={(event: ChangeEvent<HTMLInputElement>) =>
                      setPassenger(index, 'passportOrIdNumber', event.target.value)
                    }
                    error={errors[`passengers.${index}.passportOrIdNumber`]}
                    autoComplete="off"
                    maxLength={50}
                    required
                  />
                </div>
                <p className="field-hint" role="status">
                  {passengerTypeLabel(type)}
                </p>
                <div className="booking-passenger-actions">
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => removePassenger(index)}
                    disabled={drafts.length <= 1}
                    aria-label={`Remove passenger ${index + 1}`}
                  >
                    Remove passenger
                  </button>
                </div>
              </Card>
            );
          })}
          <FormActions primaryLabel="Continue to baggage" cancelHref={`/flights/${encodeURIComponent(id)}`} cancelLabel="Back to flight" />
        </form>
      ) : null}

      {step === 2 ? (
        <form onSubmit={continueFromBaggage} noValidate>
          <p className="field-hint">{baggageText}</p>
          {drafts.map((draft, index) => (
            <Card key={index} title={`Baggage for ${draft.fullName.trim() || `passenger ${index + 1}`}`}>
              {draft.bagWeights.length === 0 ? <p className="field-hint">No extra bags.</p> : null}
              {draft.bagWeights.map((weight, bagIndex) => (
                <div className="booking-bag-row" key={bagIndex}>
                  <TextField
                    label={`Extra bag ${bagIndex + 1} weight (kg)`}
                    type="number"
                    inputMode="decimal"
                    step="0.01"
                    min="0.01"
                    max={limits.maxBagWeightKg > 0 ? limits.maxBagWeightKg : undefined}
                    value={weight}
                    onChange={(event: ChangeEvent<HTMLInputElement>) =>
                      setBagWeight(index, bagIndex, event.target.value)
                    }
                    error={errors[`passengers.${index}.extraBags.${bagIndex}.weightKg`]}
                  />
                  <button type="button" className="btn btn-sm" onClick={() => removeBag(index, bagIndex)}>
                    Remove bag
                  </button>
                </div>
              ))}
              {errors[`passengers.${index}.extraBags`] ? (
                <p className="field-error">{errors[`passengers.${index}.extraBags`]}</p>
              ) : null}
              {limits.offered && draft.bagWeights.length < limits.maxExtraBags ? (
                <button type="button" className="btn btn-sm" onClick={() => addBag(index)}>
                  Add extra bag
                </button>
              ) : null}
            </Card>
          ))}
          <FormActions
            primaryLabel="Continue to summary"
            cancelLabel="Back to passengers"
            onCancel={() => setStep(1)}
          />
        </form>
      ) : null}

      {step === 3 ? (
        <div className="booking-summary">
          <Card title="Your flights">
            <FlightLine flight={flight} cabinClass={cabinClass} />
            {roundTrip && returnFlight && returnCabinClass ? (
              <FlightLine flight={returnFlight} cabinClass={returnCabinClass} />
            ) : null}
          </Card>

          <Card title="Passengers">
            <ul className="booking-passenger-list">
              {drafts.map((draft, index) => {
                const type = passengerTypeFor(draft.dateOfBirth.trim(), outboundDate);
                return (
                  <li key={index}>
                    <span className="booking-passenger-name">{draft.fullName.trim() || `Passenger ${index + 1}`}</span>
                    <span className="field-hint">{passengerTypeLabel(type)}</span>
                    <span className="field-hint">
                      {draft.bagWeights.length === 0
                        ? 'No extra bags'
                        : `${draft.bagWeights.length} extra ${draft.bagWeights.length === 1 ? 'bag' : 'bags'} (${draft.bagWeights
                            .map((weight) => `${weight} kg`)
                            .join(', ')})`}
                    </span>
                  </li>
                );
              })}
            </ul>
          </Card>

          <Card title="Baggage">
            <p>
              {bags === 0
                ? 'No extra bags.'
                : `${bags} extra ${bags === 1 ? 'bag' : 'bags'} for the trip.`}
            </p>
            <p className="field-hint">{baggageText}</p>
          </Card>

          <Card title="Total">
            <dl className="booking-total">
              <div>
                <dt>Fares</dt>
                <dd>{formatMoney(fareTotal, flight.currency)}</dd>
              </div>
              <div>
                <dt>Extra baggage</dt>
                <dd>{formatMoney(bagFee, limits.currency)}</dd>
              </div>
              <div className="booking-total-row">
                <dt>Total before payment</dt>
                <dd>{formatMoney(totalCents, flight.currency)}</dd>
              </div>
            </dl>
            <p className="field-hint">
              {counts.adults} {counts.adults === 1 ? 'adult' : 'adults'}, {counts.children}{' '}
              {counts.children === 1 ? 'child' : 'children'} and {counts.infants}{' '}
              {counts.infants === 1 ? 'infant' : 'infants'}. Infants pay 10% of the fare and take no seat.
            </p>
          </Card>

          <Alert variant="info" title="Seats are held for 10 minutes">
            Confirming holds your seats and takes you to checkout. Nothing is charged until you pay there.
          </Alert>

          {problem ? (
            <Alert variant="error" hint={problem.hint}>
              {problem.message}
            </Alert>
          ) : null}

          <FormActions
            primaryLabel="Confirm and hold seats"
            primaryType="button"
            onPrimary={() => void confirm()}
            submitting={submitting}
            submittingLabel="Holding seats…"
            disabled={unverified || submitting}
            cancelLabel="Back to baggage"
            onCancel={() => setStep(2)}
          />
        </div>
      ) : null}
    </>
  );
}
