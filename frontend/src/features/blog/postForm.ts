import { z } from 'zod';
import { POST_BODY_MAX_LENGTH, POST_MAX_TAGS, POST_TITLE_MAX_LENGTH, TAG_MAX_LENGTH, type Post } from '@/api/blog';

/** A tag as the backend stores it: trimmed and lower-case, so "Cairo" and " cairo" are the same tag. */
export function normalizeTag(tag: string): string {
  return tag.trim().toLowerCase();
}

/**
 * BLG-01 / BLG-08: the same rules as the backend's CreatePostDto and UpdatePostDto, checked before sending.
 * The backend checks them again; this only gives faster, friendlier messages.
 */
export const postFormSchema = z.object({
  title: z.string().trim()
    .min(1, 'Enter a title.')
    .max(POST_TITLE_MAX_LENGTH, `Use at most ${POST_TITLE_MAX_LENGTH} characters.`),
  body: z.string().trim()
    .min(1, 'Write the post text.')
    .max(POST_BODY_MAX_LENGTH, `Use at most ${POST_BODY_MAX_LENGTH} characters.`),
  tags: z.array(z.string().max(TAG_MAX_LENGTH, `Each tag can have at most ${TAG_MAX_LENGTH} characters.`))
    .max(POST_MAX_TAGS, `Use at most ${POST_MAX_TAGS} tags.`),
});

export type PostFormValues = z.infer<typeof postFormSchema>;

export const EMPTY_POST: PostFormValues = { title: '', body: '', tags: [] };

export function postToForm(post: Post): PostFormValues {
  return { title: post.title, body: post.body, tags: post.tags };
}

/**
 * Why a tag can't be added to the list yet, or null when it can. Shown next to the tag input before the
 * tag reaches the form, so the list itself can never hold an invalid tag.
 */
export function tagProblem(tag: string, tags: readonly string[]): string | null {
  const value = normalizeTag(tag);
  if (!value) return null;
  if (value.length > TAG_MAX_LENGTH) return `A tag can have at most ${TAG_MAX_LENGTH} characters.`;
  if (tags.includes(value)) return `#${value} is already added.`;
  if (tags.length >= POST_MAX_TAGS) return `You can add up to ${POST_MAX_TAGS} tags.`;
  return null;
}
