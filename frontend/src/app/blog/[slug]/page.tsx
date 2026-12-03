import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { postDetailPath, postHref, type PostDetail } from '@/api/blog';
import { describePost } from '@/features/blog/describePost';
import { PostView } from '@/features/blog/PostView';
import { publicGet } from '@/features/blog/publicFetch';

/**
 * BLG-02: a published post, statically generated on its first visit and then served from the cache
 * (ISR). Every 60 seconds the next visit refreshes it in the background, so edits, new comments and
 * likes show up within a minute. Only public data is cached; no cookies are sent.
 * `[slug]` holds the post id: posts have no slug field.
 */
export const revalidate = 60;

/** No post is built ahead of time; each one is generated the first time someone opens it. */
export function generateStaticParams(): Array<{ slug: string }> {
  return [];
}

type Params = Promise<{ slug: string }>;

const SITE = 'Travel Planning and Booking Platform';

/** Same request in generateMetadata and the page: Next.js runs it once per render. */
async function loadPost(slug: string): Promise<PostDetail> {
  const post = await publicGet<PostDetail>(postDetailPath(slug), revalidate);
  if (!post) notFound(); // unknown id, a draft, or a hidden post
  return post;
}

/** Title, description and sharing cards (Open Graph, Twitter) built from the post. */
export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const post = await loadPost((await params).slug);
  const title = `${post.title} | Blog | ${SITE}`;
  const description = describePost(post.body);
  const image = post.images[0];
  return {
    title,
    description,
    authors: [{ name: post.author.name }],
    keywords: post.tags,
    alternates: { canonical: postHref(post.id) },
    openGraph: {
      type: 'article',
      title: post.title,
      description,
      siteName: SITE,
      publishedTime: post.publishedAt ?? post.createdAt,
      authors: [post.author.name],
      tags: post.tags,
      images: image ? [{ url: image.url, alt: post.title }] : undefined,
    },
    twitter: { card: image ? 'summary_large_image' : 'summary', title: post.title, description },
  };
}

export default async function PostPage({ params }: { params: Params }) {
  const post = await loadPost((await params).slug);
  return <PostView post={post} />;
}
