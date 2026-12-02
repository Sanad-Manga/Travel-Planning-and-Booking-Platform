import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { EditPost } from './EditPost';
import { MyPosts } from './MyPosts';
import { apiError, draftPost, json, mountWithProviders, page } from './testing';

vi.mock('@/components/ToastProvider', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace: vi.fn() }) }));

const fetchMock = vi.fn();
beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal('fetch', fetchMock);
});

const row = (over: object) => ({
  id: 'p1', title: 'Three days in Cairo', status: 'DRAFT', isHidden: false,
  createdAt: '2026-11-20T10:00:00.000Z', likeCount: 0, commentCount: 0, ...over,
});

describe('MyPosts (BLG-03)', () => {
  it('lists my posts with title, status, date, likes and comments', async () => {
    fetchMock.mockResolvedValue(json(page([
      row({}),
      row({ id: 'p2', title: 'Nile cruise', status: 'PUBLISHED', publishedAt: '2026-11-22T08:00:00.000Z', likeCount: 4, commentCount: 2, isHidden: true }),
    ])));
    mountWithProviders(<MyPosts />);
    const table = await screen.findByRole('table');
    expect(fetchMock.mock.calls[0][0]).toBe('/api/posts/mine?page=1&limit=10');
    const [, draft, hidden] = within(table).getAllByRole('row');
    expect(within(draft).getByRole('link', { name: 'Three days in Cairo' })).toHaveAttribute('href', '/blog/p1/edit');
    expect(draft).toHaveTextContent('Draft');
    expect(draft).toHaveTextContent('Created 20 Nov 2026');
    expect(hidden).toHaveTextContent('Published');
    expect(hidden).toHaveTextContent('Hidden by moderator');
    expect(hidden).toHaveTextContent('Published 22 Nov 2026');
    expect(hidden).toHaveTextContent(/Likes\s*4/);
    expect(hidden).toHaveTextContent(/Comments\s*2/);
    // A hidden post can't be opened publicly, so it gets no "View" link.
    expect(within(hidden).queryByRole('link', { name: 'View' })).toBeNull();
  });

  it('shows an empty state with a way to write the first post', async () => {
    fetchMock.mockResolvedValue(json(page([])));
    mountWithProviders(<MyPosts />);
    expect(await screen.findByRole('heading', { name: "You haven't written any posts yet" })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Write a post' })).toHaveAttribute('href', '/blog/new');
  });

  it('pages through more than 10 posts', async () => {
    fetchMock.mockResolvedValue(json(page([row({})], { total: 11, totalPages: 2 })));
    mountWithProviders(<MyPosts />);
    await userEvent.click(await screen.findByRole('button', { name: 'Next page' }));
    expect(fetchMock.mock.calls.at(-1)?.[0]).toBe('/api/posts/mine?page=2&limit=10');
  });
});

describe('EditPost (BLG-04)', () => {
  it('loads my draft from /api/posts/mine/:id into the editor', async () => {
    fetchMock.mockResolvedValue(json(draftPost));
    mountWithProviders(<EditPost id="p1" />);
    expect(await screen.findByDisplayValue('Three days in Cairo')).toBeInTheDocument();
    expect(fetchMock.mock.calls[0][0]).toBe('/api/posts/mine/p1');
    expect(screen.getByText('Draft')).toBeInTheDocument();
  });

  it("says not found for someone else's or a deleted post", async () => {
    fetchMock.mockResolvedValue(apiError(404, 'Post not found'));
    mountWithProviders(<EditPost id="other" />);
    expect(await screen.findByRole('heading', { name: 'Post not found' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to my posts' })).toHaveAttribute('href', '/blog/mine');
  });
});
