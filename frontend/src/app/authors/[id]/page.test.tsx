import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiError, json, mountWithProviders, page } from '@/features/itineraries/testing';

const notFound = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND');
});
vi.mock('next/navigation', () => ({ notFound: () => notFound() }));

const { default: AuthorProfilePage, generateMetadata, generateStaticParams, revalidate } = await import('./page');
const { default: AuthorNotFound } = await import('./not-found');

const post = (id: string, title: string) => ({
  id,
  title,
  author: { id: 'u1', name: 'Sara Ahmed' },
  publishedAt: '2026-11-02T10:00:00.000Z',
  excerpt: 'A short start.',
  tags: ['cairo'],
  likeCount: 2,
  commentCount: 1,
});
const trip = (id: string, title: string) => ({ id, title, countryCodes: ['EG'], startDate: '2026-12-20', dayCount: 3 });
const list = (items: unknown[], pageNumber = 1, total = items.length) => ({
  items,
  page: pageNumber,
  limit: 10,
  total,
  totalPages: Math.ceil(total / 10),
});
const author = (posts: object, itineraries: object) => ({
  id: 'u1',
  name: 'Sara Ahmed',
  joinedAt: '2026-10-01T09:00:00.000Z',
  posts,
  itineraries,
});

const fetchMock = vi.fn();
let first: () => Response;
let second: () => Response;
beforeEach(() => {
  notFound.mockClear();
  first = () => json(author(list([post('p1', 'Old Cairo on foot')]), list([trip('t1', 'Nile week')])));
  second = () => json(author(list([post('p11', 'Luxor at dawn')], 2, 11), list([], 2, 1)));
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string) => {
    if (url.includes('/api/countries')) return Promise.resolve(json(page([{ code: 'EG', name: 'Egypt' }])));
    return Promise.resolve(url.includes('page=2') ? second() : first());
  });
  vi.stubGlobal('fetch', fetchMock);
});

const params = { params: Promise.resolve({ id: 'u1' }) };
const render = async () => mountWithProviders(await AuthorProfilePage(params));

describe('/authors/[id] (BLG-12)', () => {
  it('is statically generated on first visit and refreshed every minute', () => {
    expect(revalidate).toBe(60);
    expect(generateStaticParams()).toEqual([]);
  });

  it('has a title, a description and a canonical address', async () => {
    const meta = await generateMetadata(params);
    expect(meta.title).toBe('Sara Ahmed | Authors | Travel Planning and Booking Platform');
    expect(meta.description).toBe('Travel posts and public itineraries by Sara Ahmed.');
    expect(meta.alternates).toEqual({ canonical: '/authors/u1' });
  });

  it('shows the name, the join date, the published posts and the public itineraries', async () => {
    await render();
    expect(screen.getByRole('heading', { level: 1, name: 'Sara Ahmed' })).toBeInTheDocument();
    expect(screen.getByText('Joined 01 Oct 2026')).toBeInTheDocument();
    const posts = screen.getByRole('region', { name: 'Posts' });
    expect(within(posts).getByRole('link', { name: 'Old Cairo on foot' })).toHaveAttribute('href', '/blog/p1');
    const trips = screen.getByRole('region', { name: 'Public itineraries' });
    expect(within(trips).getByRole('link', { name: 'Nile week' })).toHaveAttribute('href', '/explore/t1');
    expect(trips).toHaveTextContent('Egypt');
    expect(trips).toHaveTextContent('3 days');
    expect(screen.queryByRole('navigation', { name: 'Pagination' })).not.toBeInTheDocument();
  });

  it('asks the public author endpoint without cookies', async () => {
    await render();
    const [url, options] = fetchMock.mock.calls.find(([called]) => String(called).includes('/api/authors/'))!;
    expect(url).toBe('http://localhost:3001/api/authors/u1');
    expect(options).not.toHaveProperty('credentials');
    expect(options.headers).toEqual({ Accept: 'application/json' });
  });

  it('says when the author has nothing public yet', async () => {
    first = () => json(author(list([]), list([])));
    await render();
    expect(screen.getByRole('heading', { name: 'No published posts yet' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'No public itineraries yet' })).toBeInTheDocument();
  });

  it('turns the pages of both lists together', async () => {
    first = () => json(author(list([post('p1', 'Old Cairo on foot')], 1, 11), list([trip('t1', 'Nile week')])));
    await render();
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByRole('link', { name: 'Luxor at dawn' })).toBeInTheDocument();
    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'Public itineraries' })).toHaveTextContent('No more itineraries on this page.');
    expect(fetchMock.mock.calls.map(([url]) => url)).toContain('/api/authors/u1?page=2&limit=10');
  });

  it('keeps a way back and a retry when a later page cannot be read', async () => {
    first = () => json(author(list([post('p1', 'Old Cairo on foot')], 1, 11), list([])));
    second = () => apiError(500, 'Boom');
    await render();
    await userEvent.click(screen.getByRole('button', { name: 'Next page' }));
    expect(await screen.findByRole('button', { name: /Try again|Retry/ })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Previous page' }));
    expect(await screen.findByRole('link', { name: 'Old Cairo on foot' })).toBeInTheDocument();
  });

  it('answers not found for an unknown or deactivated author', async () => {
    first = () => apiError(404, 'Author not found');
    await expect(AuthorProfilePage(params)).rejects.toThrow('NEXT_NOT_FOUND');
  });

  it('explains the not-found page', () => {
    mountWithProviders(<AuthorNotFound />);
    expect(screen.getByRole('heading', { level: 1, name: 'Author not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Show all posts' })).toHaveAttribute('href', '/blog');
  });
});
