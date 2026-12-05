'use client';

import Link from 'next/link';
import { useState } from 'react';
import { withQuery, type Schema } from '@/api/types';
import { useApi } from '@/api/useApi';
import { Alert } from '@/components/Alert';
import { EmptyState } from '@/components/EmptyState';
import { Pagination } from '@/components/Pagination';
import { Skeleton } from '@/components/Skeleton';
import { formatCalendarDate, formatDayCount } from '@/features/itineraries/format';
import { useCountries } from '@/features/itineraries/useCountries';
import { toFriendlyError } from '@/lib/apiError';
import { PostList } from '../PostList';
import styles from './author.module.css';

export type AuthorPage = Schema<'AuthorPageDto'>;

const PAGE_SIZE = 10;

function Posts({ posts }: { posts: AuthorPage['posts'] }) {
  if (posts.total === 0) return <EmptyState headingLevel={3} title="No published posts yet" description="Published stories show here." />;
  if (posts.items.length === 0) return <p className="field-hint">No more posts on this page.</p>;
  return <PostList posts={posts.items} />;
}

function Trips({ trips, countryName }: { trips: AuthorPage['itineraries']; countryName: (code: string) => string }) {
  if (trips.total === 0) return <EmptyState headingLevel={3} title="No public itineraries yet" description="Trips made public show here." />;
  if (trips.items.length === 0) return <p className="field-hint">No more itineraries on this page.</p>;
  return (
    <ul className={`grid-cards ${styles.trips}`}>
      {trips.items.map((trip) => (
        <li key={trip.id} className="card">
          <h3 className="card-title">
            <Link className={styles.title} href={`/explore/${trip.id}`}>
              {trip.title}
            </Link>
          </h3>
          <p className={styles.line}>{trip.countryCodes.map(countryName).join(', ')}</p>
          <p className={styles.meta}>
            {formatDayCount(trip.dayCount)} · Starts {formatCalendarDate(trip.startDate)}
          </p>
        </li>
      ))}
    </ul>
  );
}

/**
 * BLG-12: the author's published posts and public itineraries. Page 1 arrives with the cached page; the
 * backend has one page number for both lists, so one pager turns both and later pages are read here.
 */
export function AuthorLists({ initial, countryNames }: { initial: AuthorPage; countryNames: Record<string, string> }) {
  const [page, setPage] = useState(1);
  const later = useApi<AuthorPage>(page > 1 ? withQuery(`/api/authors/${initial.id}`, { page, limit: PAGE_SIZE }) : null);
  const { nameOf } = useCountries();
  const data = page > 1 ? later.data : initial;
  const totalPages = Math.max(initial.posts.totalPages, initial.itineraries.totalPages);

  function lists() {
    if (page > 1 && later.error) {
      const friendly = toFriendlyError(later.error);
      return (
        <Alert variant="error" hint={friendly.hint} onRetry={() => void later.mutate()}>
          {friendly.message}
        </Alert>
      );
    }
    if (!data) return <Skeleton lines={5} />;
    return (
      <>
        <section className={styles.posts} aria-labelledby="author-posts">
          <h2 id="author-posts">Posts</h2>
          <Posts posts={data.posts} />
        </section>
        <section aria-labelledby="author-itineraries">
          <h2 id="author-itineraries">Public itineraries</h2>
          <Trips trips={data.itineraries} countryName={(code) => countryNames[code] ?? nameOf(code)} />
        </section>
      </>
    );
  }

  return (
    <div className={styles.lists}>
      {lists()}
      {totalPages > 1 ? <Pagination page={page} totalPages={totalPages} onPageChange={setPage} /> : null}
    </div>
  );
}
