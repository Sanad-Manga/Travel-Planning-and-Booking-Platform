import type { Metadata } from 'next';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { PageHeader } from '@/components/PageHeader';
import { RequireAuth } from '@/components/RequireAuth';
import { PostEditor } from '@/features/blog/PostEditor';

export const metadata: Metadata = {
  title: 'Write a post | Blog | Travel Planning and Booking Platform',
  robots: { index: false },
};

/** BLG-01: write a new post. Any signed-in user may post; the editor itself is a client component. */
export default function NewPostPage() {
  return (
    <RequireAuth>
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Blog', href: '/blog' }, { label: 'Write a post' }]} />
      <PageHeader title="Write a post" description="Save it as a draft to finish later, or publish it now." />
      <PostEditor />
    </RequireAuth>
  );
}
