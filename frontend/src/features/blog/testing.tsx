import { render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { SWRConfig } from 'swr';
import type { Post } from '@/api/blog';
import { swrDefaults } from '@/api/useApi';
import { ConfirmProvider } from '@/components/ConfirmProvider';

/** Test-only helpers shared by the blog screen tests. */
export const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

export const apiError = (status: number, message: string, details?: Array<{ field: string; message: string }>) =>
  json({ statusCode: status, message, details }, status);

export const page = <T,>(items: T[], extra: Partial<{ page: number; total: number; totalPages: number }> = {}) => ({
  items, page: 1, limit: 10, total: items.length, totalPages: items.length ? 1 : 0, ...extra,
});

export const draftPost: Post = {
  id: 'p1', authorId: 'u1', title: 'Three days in Cairo', body: 'We started at the pyramids.', tags: ['cairo'],
  images: [], status: 'DRAFT', isHidden: false, itineraryId: null,
  createdAt: '2026-11-20T10:00:00.000Z', updatedAt: '2026-11-20T10:00:00.000Z',
};

export const publishedPost: Post = {
  ...draftPost, status: 'PUBLISHED', publishedAt: '2026-11-21T09:00:00.000Z',
  images: [{ id: 'img1', url: '/uploads/posts/img1.jpg' }],
};

export function mountWithProviders(ui: ReactElement) {
  return render(
    <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0 }}>
      <ConfirmProvider>{ui}</ConfirmProvider>
    </SWRConfig>,
  );
}
