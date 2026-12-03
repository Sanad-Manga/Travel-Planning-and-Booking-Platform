'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { useApi } from '@/api/useApi';
import { Alert } from '@/components/Alert';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { Card } from '@/components/Card';
import { useConfirm } from '@/components/ConfirmProvider';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { Skeleton } from '@/components/Skeleton';
import { Spinner } from '@/components/Spinner';
import { useToast } from '@/components/ToastProvider';
import { toFriendlyError } from '@/lib/apiError';
import { formatMoney } from '@/lib/formatMoney';
import {
  addDay,
  budgetSummaryPath,
  deleteDay,
  itineraryPath,
  moveDay,
  updateDay,
  type BudgetSummary,
  type CityGroup,
  type Itinerary,
  type ItineraryDay,
} from '../api';
import type { ActivityFormValues } from '../activityForm';
import { dayDeletionMessage } from '../dayDeletionMessage';
import { formatCalendarDate, formatDayCount } from '../format';
import { useCityNames } from '../useCities';
import { useCountries } from '../useCountries';
import { ActivityList } from './ActivityList';
import { DayCard, editButtonId, moveButtonId } from './DayCard';
import { DayForm } from './DayForm';
import { ItineraryNotFound, isMissing } from './ItineraryNotFound';
import { ItineraryTabs } from './ItineraryTabs';
import { VisibilityBadge } from './VisibilityBadge';

export const MAX_DAYS = 60;

function groupLabel(group: CityGroup, city: string): string {
  return group.fromDayNumber === group.toDayNumber
    ? `${city}, day ${group.fromDayNumber}`
    : `${city}, days ${group.fromDayNumber} to ${group.toDayNumber}`;
}

function groupDates(group: CityGroup): string {
  const from = formatCalendarDate(group.startDate);
  return group.startDate === group.endDate ? from : `${from} to ${formatCalendarDate(group.endDate)}`;
}

interface MovedDay {
  dayId: string;
  direction: 'up' | 'down';
}

/**
 * The itinerary page (ITN-05, ITN-07, ITN-08, ITN-09). `initial` is what the server already loaded, so the
 * days are in the first HTML. Every change re-reads the itinerary: numbers, dates and city groups are
 * derived by the backend and are never worked out here.
 */
export function ItineraryEditor({ id, initial }: { id: string; initial?: Itinerary }) {
  const confirm = useConfirm();
  const toast = useToast();
  const { data, error, isLoading, mutate } = useApi<Itinerary>(itineraryPath(id), { fallbackData: initial });
  // Only the currency name is needed here; the budget itself is on the budget tab.
  const { data: budget, error: budgetError, mutate: reloadBudget } = useApi<BudgetSummary>(data ? budgetSummaryPath(id) : null);
  const cityName = useCityNames();
  const { nameOf: countryName } = useCountries();
  const [editingId, setEditingId] = useState<string | null>(null);
  // Held here because a city group, and the form inside it, is rebuilt when its first day changes.
  const [draft, setDraft] = useState<{ cityId: string; notes: string } | null>(null);
  const closedEditorRef = useRef<string | null>(null);
  // One activity form is open at a time. Held here for the same reason as the day draft.
  const [activityForm, setActivityForm] = useState<{ dayId: string; activityId: string | null } | null>(null);
  const [activityDraft, setActivityDraft] = useState<ActivityFormValues | null>(null);
  const activityReturnFocusRef = useRef<string | null>(null);
  const [moving, setMoving] = useState(false);
  const movedRef = useRef<MovedDay | null>(null);

  // A moved day can land in another city group, which rebuilds its card. Put the keyboard back on it.
  useEffect(() => {
    const moved = movedRef.current;
    if (!moved || moving) return;
    const same = document.getElementById(moveButtonId(moved.dayId, moved.direction)) as HTMLButtonElement | null;
    const other = document.getElementById(moveButtonId(moved.dayId, moved.direction === 'up' ? 'down' : 'up'));
    (same && !same.disabled ? same : other)?.focus();
    movedRef.current = null;
  }, [moving, data]);

  // The editor that had the keyboard is gone: hand it back to the button that opened it.
  useEffect(() => {
    if (editingId !== null || !closedEditorRef.current) return;
    document.getElementById(editButtonId(closedEditorRef.current))?.focus();
    closedEditorRef.current = null;
  }, [editingId]);

  useEffect(() => {
    if (activityForm !== null || !activityReturnFocusRef.current) return;
    document.getElementById(activityReturnFocusRef.current)?.focus();
    activityReturnFocusRef.current = null;
  }, [activityForm]);

  function openActivityForm(dayId: string, activityId: string | null) {
    setActivityDraft(null);
    setActivityForm({ dayId, activityId });
  }

  function closeActivityForm(focusId: string) {
    activityReturnFocusRef.current = focusId;
    setActivityDraft(null);
    setActivityForm(null);
  }

  function openEditor(dayId: string) {
    setDraft(null);
    setEditingId(dayId);
  }

  function closeEditor(dayId: string) {
    closedEditorRef.current = dayId;
    setDraft(null);
    setEditingId(null);
  }

  // Even with a copy on screen: a 404 means it was deleted (or is no longer yours) since that copy was loaded.
  if (error && isMissing(error)) return <ItineraryNotFound />;
  if (!data) {
    if (isLoading) {
      return (
        <>
          <Spinner label="Loading itinerary" />
          <Skeleton lines={5} />
        </>
      );
    }
    const friendly = toFriendlyError(error);
    return (
      <Alert variant="error" hint={friendly.hint} onRetry={() => void mutate()}>
        {friendly.message}
      </Alert>
    );
  }

  function report(failure: unknown) {
    const { message, hint } = toFriendlyError(failure);
    toast.error(`${message} ${hint}`);
  }

  async function move(day: ItineraryDay, direction: 'up' | 'down') {
    const position = day.dayNumber + (direction === 'up' ? -1 : 1);
    setMoving(true);
    try {
      await mutate(await moveDay(id, day.id, position), { revalidate: false });
      movedRef.current = { dayId: day.id, direction };
      toast.success(`Moved to day ${position}.`);
    } catch (failure) {
      report(failure);
      await mutate();
    } finally {
      setMoving(false);
    }
  }

  async function remove(day: ItineraryDay, itinerary: Itinerary) {
    try {
      const deleted = await confirm({
        title: `Delete day ${day.dayNumber}?`,
        message: dayDeletionMessage(day, itinerary),
        confirmLabel: 'Delete day',
        cancelLabel: 'Keep day',
        destructive: true,
        onConfirm: () => deleteDay(id, day.id),
      });
      if (!deleted) return;
      toast.success('Day deleted.');
    } catch (failure) {
      report(failure);
    }
    await mutate();
  }

  const dayCount = data.days.length;

  return (
    <>
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Itineraries', href: '/itineraries' }, { label: data.title }]} />
      <PageHeader
        title={data.title}
        description={`${data.countryCodes.map(countryName).join(', ')} · starts ${formatCalendarDate(data.startDate)} · ${formatDayCount(dayCount)}`}
        action={
          <Link className="btn" href={`/itineraries/${data.id}/edit`}>
            Edit details
          </Link>
        }
      />
      <ItineraryTabs id={data.id} current="days" />
      <p>
        <VisibilityBadge visibility={data.visibility} isHidden={data.isHidden} />
      </p>

      {budgetError ? (
        <Alert variant="error" hint={toFriendlyError(budgetError).hint} onRetry={() => void reloadBudget()}>
          Budget totals could not be loaded.
        </Alert>
      ) : null}

      {dayCount === 0 ? <EmptyState title="No days yet" description="Add your first day: choose the city where you will be." /> : null}

      {data.cityGroups.map((group) => {
        const days = data.days.filter((day) => day.dayNumber >= group.fromDayNumber && day.dayNumber <= group.toDayNumber);
        const city = cityName(group.cityId);
        return (
          <section key={days[0]?.id ?? group.fromDayNumber} className="city-group" aria-label={groupLabel(group, city)}>
            <h2 className="city-group-title">{city}</h2>
            <p className="city-group-meta">
              <span>{formatDayCount(group.dayCount)}</span>
              <span>{groupDates(group)}</span>
              {budget ? <span>Budget in {budget.platformCurrency}: {formatMoney(group.subtotalCents, budget.platformCurrency)}</span> : null}
            </p>
            <ol className="day-list">
              {days.map((day) => (
                <li key={day.id}>
                  {editingId === day.id ? (
                    <div className="day-card">
                      <h3 className="day-card-title">
                        Day {day.dayNumber} · {formatCalendarDate(day.date)}
                      </h3>
                      <DayForm
                        label={`Edit day ${day.dayNumber}`}
                        initial={draft ?? { cityId: day.cityId, notes: day.notes }}
                        onDraftChange={setDraft}
                        focusNotes
                        submitLabel="Save day"
                        onCancel={() => closeEditor(day.id)}
                        onSave={async (body) => {
                          await updateDay(id, day.id, body);
                          await mutate();
                          closeEditor(day.id);
                          toast.success('Day saved.');
                        }}
                      />
                    </div>
                  ) : (
                    <DayCard
                      day={day}
                      isFirst={day.dayNumber === 1}
                      isLast={day.dayNumber === dayCount}
                      moving={moving}
                      onMove={(direction) => void move(day, direction)}
                      onEdit={() => openEditor(day.id)}
                      onDelete={() => void remove(day, data)}
                    >
                      <ActivityList
                        itineraryId={id}
                        day={day}
                        currency={budget?.platformCurrency}
                        open={activityForm?.dayId === day.id ? activityForm : null}
                        draft={activityDraft}
                        onOpen={(activityId) => openActivityForm(day.id, activityId)}
                        onClose={closeActivityForm}
                        onDraftChange={setActivityDraft}
                        onChanged={() => Promise.all([mutate(), reloadBudget()])}
                      />
                    </DayCard>
                  )}
                </li>
              ))}
            </ol>
          </section>
        );
      })}

      <div className="add-day">
        {dayCount >= MAX_DAYS ? (
          <Alert>This itinerary has {MAX_DAYS} days, which is the most it can have.</Alert>
        ) : (
          <Card title="Add a day">
            <DayForm
              label="Add a day"
              submitLabel="Add day"
              onSave={async (body) => {
                await addDay(id, body);
                await mutate();
                toast.success('Day added.');
              }}
            />
          </Card>
        )}
      </div>
    </>
  );
}
