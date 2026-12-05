import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';

export const metadata: Metadata = {
  title: 'Author not found | Authors | Travel Planning and Booking Platform',
  robots: { index: false },
};

/** BLG-12: an unknown id or a deactivated account. Both look the same on purpose. */
export default function AuthorNotFound() {
  return (
    <>
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Blog', href: '/blog' }, { label: 'Author not found' }]} />
      <PageHeader title="Author not found" description="This author does not exist or is no longer active." />
      <EmptyState title="Nothing to show here" description="Read the travel stories instead." action={{ label: 'Show all posts', href: '/blog' }} />
    </>
  );
}
