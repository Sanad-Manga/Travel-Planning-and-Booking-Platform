import Image from 'next/image';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';
import { formatMoney } from '@/lib/formatMoney';
import { formatCalendarDate, formatDayCount } from '../format';
import { CloneButton } from './CloneButton';
import type { PlaceNames, PublicItinerary } from './publicData';
import styles from './explore.module.css';

type Day = PublicItinerary['days'][number];
type Category = PublicItinerary['budget']['totals'][number]['byCategory'][number]['category'];

const CATEGORY_LABELS: Record<Category, string> = {
  FOOD: 'Food',
  ACCOMMODATION: 'Accommodation',
  IN_CITY_TRANSPORT: 'In-city transport',
  ACTIVITIES: 'Activities',
  INTERCITY_TRANSPORT: 'Transport between cities',
};

function PublicDay({ day, city }: { day: Day; city: string }) {
  return (
    <article className="day-card">
      <h3 className="day-card-title">
        Day {day.dayNumber} · {city} · {formatCalendarDate(day.date)}
      </h3>
      {day.notes ? <p className="day-card-notes">{day.notes}</p> : null}
      {day.activities.length > 0 ? (
        <ul className={styles.activities} aria-label={`Activities on day ${day.dayNumber}`}>
          {day.activities.map((activity) => (
            <li key={activity.id}>
              <h4 className={styles.activityName}>
                {activity.time ? <span className={styles.time}>{activity.time} </span> : null}
                {activity.name}
              </h4>
              {activity.description ? <p className="day-card-notes">{activity.description}</p> : null}
              {activity.costCents !== null ? <p className={styles.meta}>Cost: {formatMoney(activity.costCents, activity.currency)}</p> : null}
              {activity.images.length > 0 ? (
                <ul className={styles.photos}>
                  {activity.images.map((image, index) => (
                    <li key={image.id}>
                      <Image src={image.url} alt={`${activity.name}, photo ${index + 1}`} width={128} height={96} unoptimized />
                    </li>
                  ))}
                </ul>
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}
      {!day.notes && day.activities.length === 0 ? <p className="field-hint">Nothing planned for this day yet.</p> : null}
    </article>
  );
}

/** ITN-21: totals per currency. Amounts in different currencies are never added together. */
function PublicBudget({ budget }: { budget: PublicItinerary['budget'] }) {
  return (
    <section className={styles.budget} aria-labelledby="public-budget">
      <h2 id="public-budget">Budget</h2>
      {budget.totals.length === 0 ? <p className="field-hint">No costs have been added.</p> : null}
      {budget.totals.map((block) => (
        <div key={block.currency} className="card">
          <h3 className="card-title">
            {block.currency} total: {formatMoney(block.totalCents, block.currency)}
          </h3>
          <dl className={styles.totals}>
            {block.byCategory
              .filter((line) => line.totalCents > 0)
              .map((line) => (
                <div key={line.category}>
                  <dt>{CATEGORY_LABELS[line.category]}</dt>
                  <dd>{formatMoney(line.totalCents, block.currency)}</dd>
                </div>
              ))}
          </dl>
          <h4 className={styles.activityName}>By day</h4>
          <dl className={styles.totals}>
            {block.byDay
              .filter((line) => line.totalCents > 0)
              .map((line) => (
                <div key={line.dayId}>
                  <dt>
                    Day {line.dayNumber}, {formatCalendarDate(line.date)}
                  </dt>
                  <dd>{formatMoney(line.totalCents, block.currency)}</dd>
                </div>
              ))}
          </dl>
        </div>
      ))}
    </section>
  );
}

/** ITN-21: a public itinerary, read-only: author, days, activities and budget. */
export function PublicItineraryView({ trip, names }: { trip: PublicItinerary; names: PlaceNames }) {
  const countries = trip.countryCodes.map(names.country).join(', ');
  return (
    <>
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Explore', href: '/explore' }, { label: trip.title }]} />
      <PageHeader
        title={trip.title}
        description={`By ${trip.author.name} · ${countries} · starts ${formatCalendarDate(trip.startDate)} · ${formatDayCount(trip.days.length)}`}
        action={<CloneButton id={trip.id} />}
      />
      <p>
        <Link className={styles.title} href={`/authors/${trip.author.id}`}>
          More from {trip.author.name}
        </Link>
      </p>
      {trip.clonedFrom ? <p className={styles.meta}>Based on a trip by {trip.clonedFrom.authorName}.</p> : null}
      <p className="field-hint">A clone copies the days, activities and budget. Photos are not copied.</p>

      <section className={styles.days} aria-labelledby="public-days">
        <h2 id="public-days">Day by day</h2>
        {trip.days.length === 0 ? <EmptyState headingLevel={3} title="No days yet" description="The author has not added any days." /> : null}
        <ol className="day-list">
          {trip.days.map((day) => (
            <li key={day.id}>
              <PublicDay day={day} city={names.city(day.cityId)} />
            </li>
          ))}
        </ol>
      </section>

      <PublicBudget budget={trip.budget} />
    </>
  );
}
