import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { EmptyState } from '@/components/EmptyState';
import { PageHeader } from '@/components/PageHeader';

export const metadata: Metadata = {
  title: 'Post not found | Blog | Travel Planning and Booking Platform',
  robots: { index: false },
};

/** BLG-02: an unknown post, a draft, or a post hidden by a moderator. Next.js answers with status 404. */
export default function PostNotFound() {
  return (
    <>
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Blog', href: '/blog' }, { label: 'Post not found' }]} />
      <PageHeader title="Post not found" description="This post does not exist, is not published, or was removed." />
      <EmptyState icon="📝" title="Nothing to read here" description="Browse the other travel stories instead."
        action={{ label: 'Show all posts', href: '/blog' }} />
    </>
  );
}
