import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { PageHeader } from '@/components/PageHeader';
import { AuthorLists, type AuthorPage } from '@/features/blog/author/AuthorLists';
import { publicGet } from '@/features/blog/publicFetch';
import { loadPlaceNames } from '@/features/itineraries/explore/publicData';
import { formatInZone } from '@/lib/formatInZone';

/**
 * BLG-12: a public author page, statically generated on its first visit and then served from the cache
 * (ISR). The next visit after 60 seconds refreshes it in the background, so a new post, a trip made
 * private or a deactivated account shows within a minute. Only public data is cached; no cookies are sent.
 * The number must be written out here: Next.js reads it without running the file.
 */
export const revalidate = 60;

/** No author is built ahead of time. */
export function generateStaticParams(): Array<{ id: string }> {
  return [];
}

type Params = Promise<{ id: string }>;

const SITE = 'Travel Planning and Booking Platform';

/** The same request serves generateMetadata and the page: Next.js runs it once per render. */
async function loadAuthor(params: Params): Promise<AuthorPage> {
  const { id } = await params;
  const author = await publicGet<AuthorPage>(`/api/authors/${encodeURIComponent(id)}`, revalidate);
  if (!author) notFound(); // unknown or malformed id, or a deactivated account
  return author;
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const author = await loadAuthor(params);
  const description = `Travel posts and public itineraries by ${author.name}.`;
  return {
    title: `${author.name} | Authors | ${SITE}`,
    description,
    alternates: { canonical: `/authors/${author.id}` },
    openGraph: { type: 'profile', title: author.name, description, siteName: SITE },
  };
}

export default async function AuthorProfilePage({ params }: { params: Params }) {
  const author = await loadAuthor(params);
  const codes = [...new Set(author.itineraries.items.flatMap((trip) => trip.countryCodes))];
  // The names go into the cached HTML. No codes are passed, so no city list is read.
  const names = await loadPlaceNames([]);
  const countryNames = Object.fromEntries(codes.map((code) => [code, names.country(code)]));

  return (
    <>
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Blog', href: '/blog' }, { label: author.name }]} />
      <PageHeader title={author.name} description={`Joined ${formatInZone(author.joinedAt, 'UTC', { dateOnly: true })}`} />
      <AuthorLists initial={author} countryNames={countryNames} />
    </>
  );
}
