import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { PostEditor } from './PostEditor';
import { apiError, draftPost, json, mountWithProviders, publishedPost } from './testing';

const toast = { success: vi.fn(), error: vi.fn() };
const replace = vi.fn();
vi.mock('@/components/ToastProvider', () => ({ useToast: () => toast }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ replace }) }));

const fetchMock = vi.fn();
let answer: () => Promise<Response>;

beforeEach(() => {
  replace.mockReset();
  toast.success.mockReset();
  answer = () => Promise.resolve(json({ ...draftPost, id: 'new1' }, 201));
  fetchMock.mockReset();
  fetchMock.mockImplementation(() => answer());
  vi.stubGlobal('fetch', fetchMock);
});

const sent = (method: string) => fetchMock.mock.calls.filter(([, init]) => init?.method === method);
const bodyOf = (call: unknown[]) => JSON.parse((call[1] as RequestInit).body as string);

async function fill(title = 'Three days in Cairo', text = 'We started at the pyramids.') {
  await userEvent.type(screen.getByLabelText(/Title/), title);
  await userEvent.type(screen.getByLabelText(/Text/), text);
}

const tagBox = () => screen.getByRole('textbox', { name: 'Tags' });
const addTag = (tag: string) => userEvent.type(tagBox(), `${tag}{Enter}`);

describe('PostEditor: new post (BLG-01)', () => {
  it('checks title and text before sending anything', async () => {
    mountWithProviders(<PostEditor />);
    await userEvent.click(screen.getByRole('button', { name: 'Publish post' }));
    expect(await screen.findByText('Enter a title.')).toBeInTheDocument();
    expect(screen.getByText('Write the post text.')).toBeInTheDocument();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('saves a draft with lower-case tags, then opens it in the editor for images', async () => {
    mountWithProviders(<PostEditor />);
    await fill();
    await addTag('Cairo');
    await userEvent.type(tagBox(), 'Food,');
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() => expect(replace).toHaveBeenCalledWith('/blog/new1/edit'));
    expect(sent('POST')[0][0]).toBe('/api/posts');
    expect(bodyOf(sent('POST')[0])).toEqual({ title: 'Three days in Cairo', body: 'We started at the pyramids.', tags: ['cairo', 'food'], status: 'DRAFT' });
    expect(toast.success).toHaveBeenCalledWith('Draft saved. You can add images now.');
    // Still disabled while the editor opens, so a second click cannot create the post twice.
    expect(screen.getByRole('button', { name: /Save draft/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Publish post' })).toBeDisabled();
  });

  it('publishes straight away with the main button', async () => {
    mountWithProviders(<PostEditor />);
    await fill();
    await userEvent.click(screen.getByRole('button', { name: 'Publish post' }));
    await waitFor(() => expect(sent('POST')).toHaveLength(1));
    expect(bodyOf(sent('POST')[0])).toMatchObject({ status: 'PUBLISHED', tags: [] });
  });

  it('asks to save first before images can be added', () => {
    mountWithProviders(<PostEditor />);
    expect(screen.getByText(/Save a draft first to add up to 5 images/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Images')).toBeNull();
  });
});

describe('PostEditor: tags (BLG-08)', () => {
  it('allows 5 tags, no duplicates, at most 30 characters each, and removes them', async () => {
    mountWithProviders(<PostEditor />);
    await addTag('cairo');
    await addTag('CAIRO');
    expect(screen.getByText('#cairo is already added.')).toBeInTheDocument();
    await userEvent.clear(tagBox());
    await addTag('x'.repeat(31));
    expect(screen.getByText('A tag can have at most 30 characters.')).toBeInTheDocument();
    await userEvent.clear(tagBox());
    for (const tag of ['nile', 'food', 'history', 'luxor']) await addTag(tag);
    expect(screen.getByText(/5\/5 used/)).toBeInTheDocument();
    expect(tagBox()).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: 'Remove tag nile' }));
    expect(screen.getByText(/4\/5 used/)).toBeInTheDocument();
    expect(tagBox()).toBeEnabled();
  });

  it('splits pasted or typed commas into tags, even when the keyboard reports no comma key', async () => {
    mountWithProviders(<PostEditor />);
    // fireEvent.change sends only the new text, like a phone keyboard or a paste: no keydown at all.
    fireEvent.change(tagBox(), { target: { value: 'Aswan, Nile,lux' } });
    expect(screen.getByText('#aswan')).toBeInTheDocument();
    expect(screen.getByText('#nile')).toBeInTheDocument();
    expect(tagBox()).toHaveValue('lux');
    fireEvent.change(tagBox(), { target: { value: 'nile,' } });
    expect(screen.getByText('#nile is already added.')).toBeInTheDocument();
    expect(tagBox()).toHaveValue('nile');
    expect(screen.getByText(/2\/5 used/)).toBeInTheDocument();
  });

  it('Enter in the tag box adds a tag and does not submit the post', async () => {
    mountWithProviders(<PostEditor />);
    await fill();
    await addTag('cairo');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('PostEditor: editing (BLG-04, BLG-10)', () => {
  it('a draft is published with PATCH and stays in the editor', async () => {
    answer = () => Promise.resolve(json({ ...draftPost, status: 'PUBLISHED', publishedAt: '2026-11-29T10:00:00.000Z' }));
    mountWithProviders(<PostEditor post={draftPost} />);
    expect(screen.getByLabelText(/Title/)).toHaveValue('Three days in Cairo');
    expect(screen.getByText('#cairo')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Publish post' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Post published.'));
    expect(sent('PATCH')[0][0]).toBe('/api/posts/p1');
    expect(bodyOf(sent('PATCH')[0])).toMatchObject({ status: 'PUBLISHED', tags: ['cairo'] });
    expect(replace).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Save changes' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View post' })).toHaveAttribute('href', '/blog/p1');
  });

  it('a published post offers "Save changes" and "Move to drafts", and shows its images', async () => {
    answer = () => Promise.resolve(json(draftPost));
    mountWithProviders(<PostEditor post={publishedPost} />);
    expect(screen.getByRole('img', { name: 'Images preview 1' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Move to drafts' }));
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Post moved to drafts.'));
    expect(bodyOf(sent('PATCH')[0])).toMatchObject({ status: 'DRAFT' });
  });

  it("shows the backend's field errors next to the fields", async () => {
    answer = () => Promise.resolve(apiError(400, 'Validation failed', [
      { field: 'title', message: 'title must not be blank' },
      { field: 'tags.0', message: 'each tag must be at most 30 characters' },
    ]));
    mountWithProviders(<PostEditor post={draftPost} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByText('title must not be blank')).toBeInTheDocument();
    expect(screen.getByText('each tag must be at most 30 characters')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled();
  });

  it('shows other failures in an alert and lets the author try again', async () => {
    answer = () => Promise.resolve(apiError(404, 'Post not found'));
    mountWithProviders(<PostEditor post={draftPost} />);
    await userEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Save draft' })).toBeEnabled();
  });

  it('warns the author when a moderator hid the post', () => {
    mountWithProviders(<PostEditor post={{ ...publishedPost, isHidden: true }} />);
    expect(screen.getByText('Hidden by a moderator')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'View post' })).toBeNull();
  });
});
