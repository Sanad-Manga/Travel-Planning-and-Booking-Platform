import { render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { describePost } from '@/features/blog/describePost';

vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NEXT_NOT_FOUND'); } }));

const page = await import('./page');
const { default: PostPage, generateMetadata, generateStaticParams, revalidate } = page;

const post = {
  id: 'p1', title: 'Three days in Cairo', author: { id: 'u1', name: 'Mona Adel' },
  body: 'We started at the pyramids.\nThen koshary.\n\nDay two: <b>the Nile</b>.',
  tags: ['cairo', 'road trip'], images: [{ id: 'i1', url: '/uploads/posts/i1.jpg' }, { id: 'i2', url: '/uploads/posts/i2.png' }],
  publishedAt: '2026-11-20T14:30:00.000Z', createdAt: '2026-11-19T10:00:00.000Z', likeCount: 1, commentCount: 12,
  comments: [{ id: 'c1', postId: 'p1', author: { id: 'u2', name: 'Ali' }, body: 'Great tips!', createdAt: '2026-11-21T08:00:00.000Z', updatedAt: '2026-11-21T08:00:00.000Z' }],
  itinerary: null,
};

const fetchMock = vi.fn();
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const params = (slug = 'p1') => ({ params: Promise.resolve({ slug }) });

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('/blog/[slug] (BLG-02)', () => {
  it('is built on first visit and refreshed every 60 seconds (ISR), with no cookies sent', async () => {
    expect(revalidate).toBe(60);
    expect(generateStaticParams()).toEqual([]);
    fetchMock.mockResolvedValue(json(post));
    await PostPage(params());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('http://localhost:3001/api/posts/p1');
    expect(init).toEqual({ headers: { Accept: 'application/json' }, next: { revalidate: 60 } });
  });

  it('shows title, author, date, text, tags, images, like count and comments', async () => {
    fetchMock.mockResolvedValue(json(post));
    render(await PostPage(params()));
    expect(screen.getByRole('heading', { level: 1, name: 'Three days in Cairo' })).toBeInTheDocument();
    expect(screen.getByText(/By Mona Adel/)).toHaveTextContent('20 Nov 2026');
    // Paragraphs split on blank lines; HTML in the text is shown as text, never rendered.
    expect(screen.getByText(/We started at the pyramids/)).toBeInTheDocument();
    expect(screen.getByText('Day two: <b>the Nile</b>.')).toBeInTheDocument();
    const tags = within(screen.getByRole('list', { name: 'Tags' }));
    expect(tags.getByRole('link', { name: '#road trip' })).toHaveAttribute('href', '/blog/tag/road%20trip');
    expect(screen.getAllByRole('img')).toHaveLength(2);
    expect(screen.getByRole('img', { name: 'Image 1 of 2 from "Three days in Cairo"' })).toHaveAttribute('src', '/uploads/posts/i1.jpg');
    expect(screen.getByText('1 like · 12 comments')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Comments (12)' })).toBeInTheDocument();
    expect(screen.getByText('Great tips!')).toBeInTheDocument();
    expect(screen.getByText('Showing the first 1 of 12 comments.')).toBeInTheDocument();
  });

  it('says when there are no comments yet and shows no gallery without images', async () => {
    fetchMock.mockResolvedValue(json({ ...post, images: [], comments: [], commentCount: 0, tags: [] }));
    render(await PostPage(params()));
    expect(screen.getByText('No comments yet.')).toBeInTheDocument();
    expect(screen.queryByRole('img')).toBeNull();
    expect(screen.queryByRole('list', { name: 'Tags' })).toBeNull();
  });

  it('shows the not-found page for an unknown post, a draft or a hidden post (backend 404)', async () => {
    fetchMock.mockResolvedValue(json({ statusCode: 404, message: 'Post not found' }, 404));
    await expect(PostPage(params('missing'))).rejects.toThrow('NEXT_NOT_FOUND');
    await expect(generateMetadata(params('missing'))).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('lets other backend failures reach the error page', async () => {
    fetchMock.mockResolvedValue(json({ statusCode: 500, message: 'Internal server error' }, 500));
    await expect(PostPage(params())).rejects.toMatchObject({ name: 'ApiError', statusCode: 500 });
  });

  it('has metadata for sharing: title, description, canonical, Open Graph article and Twitter card', async () => {
    fetchMock.mockResolvedValue(json(post));
    const meta = await generateMetadata(params());
    expect(meta.title).toBe('Three days in Cairo | Blog | Travel Planning and Booking Platform');
    expect(meta.description).toBe('We started at the pyramids. Then koshary. Day two: <b>the Nile</b>.');
    expect(meta.alternates).toEqual({ canonical: '/blog/p1' });
    expect(meta.openGraph).toMatchObject({
      type: 'article', title: 'Three days in Cairo', publishedTime: '2026-11-20T14:30:00.000Z',
      authors: ['Mona Adel'], tags: ['cairo', 'road trip'], images: [{ url: '/uploads/posts/i1.jpg', alt: 'Three days in Cairo' }],
    });
    expect(meta.twitter).toMatchObject({ card: 'summary_large_image' });
  });

  it('uses a small Twitter card when the post has no image', async () => {
    fetchMock.mockResolvedValue(json({ ...post, images: [] }));
    const meta = await generateMetadata(params());
    expect(meta.openGraph).toMatchObject({ images: undefined });
    expect(meta.twitter).toMatchObject({ card: 'summary' });
  });
});

describe('describePost', () => {
  it('keeps a short text whole on one line', () => {
    expect(describePost('  Short\n\ntext ')).toBe('Short text');
  });

  it('cuts a long text at a word, under 160 characters, with an ellipsis', () => {
    const text = describePost('word '.repeat(60));
    expect(text.length).toBeLessThanOrEqual(160);
    expect(text).toMatch(/word…$/);
  });
});
