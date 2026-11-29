'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import {
  createPost, editPostHref, POST_BODY_MAX_LENGTH, POST_MAX_IMAGES, POST_TITLE_MAX_LENGTH, postHref, updatePost,
  type Post, type PostStatus,
} from '@/api/blog';
import { removeImage, uploadImage } from '@/api/uploads';
import { Alert } from '@/components/Alert';
import { ImageUploader, type ImageReference } from '@/components/ImageUploader';
import { Spinner } from '@/components/Spinner';
import { TextField } from '@/components/TextField';
import { useToast } from '@/components/ToastProvider';
import { ApiError } from '@/lib/api';
import { toFriendlyError, type FriendlyError } from '@/lib/apiError';
import { applyApiErrors } from '@/lib/formErrors';
import { EMPTY_POST, postFormSchema, postToForm, type PostFormValues } from './postForm';
import { TagInput } from './TagInput';
import styles from './blog.module.css';

const FIELDS = ['title', 'body', 'tags'] as const;

/** The backend names one list entry ("tags.2"); the form has one field for the whole list. */
function onFormFields(error: ApiError): ApiError {
  return new ApiError(error.statusCode, error.message,
    error.details.map(({ field, message }) => ({ field: field.startsWith('tags') ? 'tags' : field, message })));
}

export interface PostEditorProps {
  /** The post being edited; leave out to write a new one. */
  post?: Post;
}

/**
 * BLG-01 / BLG-04 / BLG-08 / BLG-10: title, body and tags, saved as a draft or published, plus up to
 * 5 images. Images belong to a saved post, so a new post is saved first and then opened in the editor.
 */
export function PostEditor({ post: initial }: PostEditorProps) {
  const router = useRouter();
  const toast = useToast();
  const [post, setPost] = useState(initial);
  const [images, setImages] = useState<readonly ImageReference[]>(initial?.images ?? []);
  const [pending, setPending] = useState<PostStatus | null>(null);
  const [banner, setBanner] = useState<FriendlyError | null>(null);
  const { register, control, handleSubmit, setError, formState: { errors } } = useForm<PostFormValues>({
    resolver: zodResolver(postFormSchema),
    defaultValues: initial ? postToForm(initial) : EMPTY_POST,
  });

  const published = post?.status === 'PUBLISHED';

  const save = (status: PostStatus) => handleSubmit(async (values) => {
    setBanner(null);
    setPending(status);
    try {
      const body = { ...values, status };
      if (!post) {
        const created = await createPost(body);
        toast.success(status === 'PUBLISHED' ? 'Post published. You can add images now.' : 'Draft saved. You can add images now.');
        router.replace(editPostHref(created.id));
        return; // keep the buttons disabled while the editor opens, so the post is never created twice
      }
      const updated = await updatePost(post.id, body);
      setPost(updated);
      toast.success(status === 'PUBLISHED' ? (published ? 'Changes saved.' : 'Post published.') : (published ? 'Post moved to drafts.' : 'Draft saved.'));
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 400 && error.details.length > 0) {
        const rest = applyApiErrors(onFormFields(error), setError, FIELDS);
        if (rest) setBanner({ message: rest, hint: 'Check what you entered and try again.', fieldErrors: {}, retryable: false });
      } else {
        setBanner(toFriendlyError(error));
      }
    }
    setPending(null);
  });

  // The main action always leaves the post published: it publishes a draft, or saves a published post.
  const primaryLabel = published ? 'Save changes' : 'Publish post';
  const secondaryLabel = published ? 'Move to drafts' : 'Save draft';

  return (
    <form className={`auth-form ${styles.editor}`} noValidate onSubmit={(event) => void save('PUBLISHED')(event)}>
      {post?.isHidden ? (
        <Alert variant="warning" title="Hidden by a moderator">
          Only you and the administrators can see this post. You can still edit it.
        </Alert>
      ) : null}
      {banner ? <Alert variant="error" hint={banner.hint}>{banner.message}</Alert> : null}
      {post ? (
        <p className={styles.meta}>
          Status: <strong>{published ? 'Published' : 'Draft'}</strong>
          {published && !post.isHidden ? <> · <Link href={postHref(post.id)}>View post</Link></> : null}
        </p>
      ) : null}

      <TextField label="Title" required maxLength={POST_TITLE_MAX_LENGTH} hint={`Up to ${POST_TITLE_MAX_LENGTH} characters.`}
        error={errors.title?.message} {...register('title')} />

      <div className="field">
        <label className="field-label" htmlFor="post-body">
          Text<span className="field-required" aria-hidden="true">*</span>
        </label>
        <textarea id="post-body" className={`field-input ${styles.body}`} rows={12} required maxLength={POST_BODY_MAX_LENGTH}
          aria-invalid={errors.body ? true : undefined} aria-describedby={errors.body ? 'post-body-error' : undefined}
          {...register('body')} />
        {errors.body ? <p id="post-body-error" className="field-error">{errors.body.message}</p> : null}
      </div>

      <Controller control={control} name="tags"
        render={({ field }) => <TagInput tags={field.value} onChange={field.onChange} error={errors.tags?.message} disabled={pending !== null} />} />

      {post ? (
        <ImageUploader key={post.id} label="Images" maxImages={POST_MAX_IMAGES} images={images} onChange={setImages}
          disabled={pending !== null}
          upload={(file) => uploadImage({ kind: 'post', id: post.id }, file)}
          remove={(image) => removeImage({ kind: 'post', id: post.id, imageId: image.id })} />
      ) : (
        <p className="field-hint">Save a draft first to add up to {POST_MAX_IMAGES} images (JPG or PNG, up to 5 MB each).</p>
      )}

      <div className="form-actions">
        <button type="submit" className="btn btn-primary" disabled={pending !== null} aria-busy={pending === 'PUBLISHED' || undefined}>
          {pending === 'PUBLISHED' ? <Spinner size="sm" label="Saving post" /> : null} {primaryLabel}
        </button>
        <button type="button" className="btn" disabled={pending !== null} aria-busy={pending === 'DRAFT' || undefined}
          onClick={() => void save('DRAFT')()}>
          {pending === 'DRAFT' ? <Spinner size="sm" label="Saving draft" /> : null} {secondaryLabel}
        </button>
        <Link className="btn" href="/blog/mine">Cancel</Link>
      </div>
    </form>
  );
}
