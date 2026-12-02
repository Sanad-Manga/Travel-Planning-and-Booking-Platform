import type { Metadata } from 'next';
import Link from 'next/link';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { PageHeader } from '@/components/PageHeader';
import { RequireAuth } from '@/components/RequireAuth';
import { MyPosts } from '@/features/blog/MyPosts';

export const metadata: Metadata = {
  title: 'My posts | Blog | Travel Planning and Booking Platform',
  robots: { index: false },
};

/** BLG-03: my own posts with their status, drafts included. */
export default function MyPostsPage() {
  return (
    <RequireAuth>
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Blog', href: '/blog' }, { label: 'My posts' }]} />
      <PageHeader title="My posts" description="Your drafts and published posts, newest first."
        action={<Link className="btn btn-primary" href="/blog/new">Write a post</Link>} />
      <MyPosts />
    </RequireAuth>
  );
}
