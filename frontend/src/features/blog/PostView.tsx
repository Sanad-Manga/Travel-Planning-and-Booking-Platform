import Image from 'next/image';
import Link from 'next/link';
import { tagHref, type PostDetail } from '@/api/blog';
import { Breadcrumbs } from '@/components/Breadcrumbs';
import { PageHeader } from '@/components/PageHeader';
import { emptyMessages } from '@/components/emptyMessages';
import { formatInZone } from '@/lib/formatInZone';
import styles from './blog.module.css';

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;
const day = (iso: string) => formatInZone(iso, 'UTC', { dateOnly: true });

/** The post text as paragraphs: a blank line starts a new paragraph, a single line break is kept. */
function paragraphs(body: string): string[] {
  return body.split(/\n\s*\n/).map((part) => part.trim()).filter(Boolean);
}

/**
 * BLG-02: one published post with title, author, date, text, tags, images, like count and comments.
 * Rendered on the server; the text is plain text (React escapes it), never HTML from the author.
 */
export function PostView({ post }: { post: PostDetail }) {
  const date = post.publishedAt ?? post.createdAt;
  return (
    <article>
      <Breadcrumbs items={[{ label: 'Home', href: '/' }, { label: 'Blog', href: '/blog' }, { label: post.title }]} />
      <PageHeader title={post.title} />
      <p className={styles.meta}>
        By {post.author.name} · <time dateTime={date}>{day(date)}</time>
      </p>
      {post.tags.length > 0 ? (
        <ul className={styles.tags} aria-label="Tags">
          {post.tags.map((tag) => (
            <li key={tag}><Link className={styles.tag} href={tagHref(tag)}>#{tag}</Link></li>
          ))}
        </ul>
      ) : null}

      <div className={styles.postBody}>
        {paragraphs(post.body).map((text, index) => <p key={index}>{text}</p>)}
      </div>

      {post.images.length > 0 ? (
        <ul className={styles.gallery} aria-label="Images">
          {post.images.map((image, index) => (
            <li key={image.id}>
              <Image src={image.url} alt={`Image ${index + 1} of ${post.images.length} from "${post.title}"`}
                width={800} height={600} unoptimized className={styles.galleryImage} />
            </li>
          ))}
        </ul>
      ) : null}

      <p className={styles.counts}>
        {plural(post.likeCount, 'like')} · {plural(post.commentCount, 'comment')}
      </p>

      <section aria-labelledby="comments-heading" className={styles.comments}>
        <h2 id="comments-heading">Comments ({post.commentCount})</h2>
        {post.comments.length === 0 ? (
          <p className={styles.meta}>{emptyMessages.comments.title}.</p>
        ) : (
          <ol className={styles.commentList}>
            {post.comments.map((comment) => (
              <li key={comment.id} className={styles.comment}>
                <p className={styles.meta}>
                  {comment.author.name} · <time dateTime={comment.createdAt}>{day(comment.createdAt)}</time>
                </p>
                <p className={styles.commentBody}>{comment.body}</p>
              </li>
            ))}
          </ol>
        )}
        {post.commentCount > post.comments.length ? (
          <p className={styles.meta}>Showing the first {post.comments.length} of {post.commentCount} comments.</p>
        ) : null}
      </section>

      <p><Link href="/blog">Back to all posts</Link></p>
    </article>
  );
}
