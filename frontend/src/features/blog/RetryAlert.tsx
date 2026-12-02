'use client';

import { useRouter } from 'next/navigation';
import { Alert } from '@/components/Alert';

/**
 * The error state of a server-rendered blog list, with a "Try again" button. The list is loaded on the
 * server, so retrying means rendering the same page (same path and query) again: `router.refresh()` asks
 * the server for a fresh render without a full reload or losing the scroll position.
 */
export function RetryAlert({ message, hint }: { message: string; hint: string }) {
  const router = useRouter();
  return (
    <Alert variant="error" title="We couldn't load the posts" hint={hint} onRetry={() => router.refresh()}>
      {message}
    </Alert>
  );
}
