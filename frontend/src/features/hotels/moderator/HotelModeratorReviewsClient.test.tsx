import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { SWRConfig } from 'swr';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { HotelReview, HotelReviewsResponse } from '@/api/hotels';
import { swrDefaults } from '@/api/useApi';
import { HotelModeratorReviewsClient } from './HotelModeratorReviewsClient';

const state = vi.hoisted(() => ({
  auth: { user: null as null | { role: string; hotelId: string }, loading: false },
}));
const fetchMock = vi.fn();

vi.mock('@/components/AuthProvider', () => ({ useAuth: () => state.auth }));

function review(overrides: Partial<HotelReview> = {}): HotelReview {
  return {
    id: 'review-1',
    rating: 5,
    comment: 'A lovely stay',
    authorName: 'Mona Adel',
    createdAt: '2026-11-20T14:30:00.000Z',
    ...overrides,
  };
}

function reviewsPage(items: HotelReview[], totalPages = 1, total = items.length, page = 1): HotelReviewsResponse {
  return {
    averageRating: 4.5,
    reviewCount: items.length,
    reviews: {
      items,
      page,
      limit: 10,
      total,
      totalPages,
    },
  };
}

function response(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), { status });
}

function mount() {
  render(
    <SWRConfig value={{ ...swrDefaults, provider: () => new Map(), dedupingInterval: 0, shouldRetryOnError: false }}>
      <HotelModeratorReviewsClient />
    </SWRConfig>,
  );
}

beforeEach(() => {
  state.auth = { user: { role: 'HOTEL_MODERATOR', hotelId: 'hotel-1' }, loading: false };
  fetchMock.mockReset().mockResolvedValue(response(reviewsPage([review()])));
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => vi.unstubAllGlobals());

describe('HotelModeratorReviewsClient (HTL-26)', () => {
  it('lists guest reviews and lets the moderator reply once', async () => {
    const user = userEvent.setup();
    const savedReply = review({
      reply: 'Thank you for staying with us!',
      repliedAt: '2026-11-21T09:00:00.000Z',
    });
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'POST') return Promise.resolve(response(savedReply));
      return Promise.resolve(response(reviewsPage([review()])));
    });
    mount();

    expect(await screen.findByText('Mona Adel')).toBeInTheDocument();
    expect(screen.getByText('A lovely stay')).toBeInTheDocument();
    expect(String(fetchMock.mock.calls[0][0])).toContain('/api/hotels/hotel-1/reviews?page=1&limit=10');

    await user.type(screen.getByRole('textbox', { name: "Reply to Mona Adel's review" }), 'Thank you for staying with us!');
    await user.click(screen.getByRole('button', { name: 'Send reply to Mona Adel' }));
    expect(await screen.findByText('Thank you for staying with us!')).toBeInTheDocument();
    expect(screen.getByText('Hotel reply')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: "Reply to Mona Adel's review" })).not.toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([input, init]) =>
      String(input).endsWith('/api/reviews/review-1/reply') &&
      init?.method === 'POST' &&
      JSON.parse(String(init.body)).reply === 'Thank you for staying with us!',
    )).toBe(true);
  });

  it('shows the server message when the review already has a reply', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL, init?: RequestInit) => {
      if (init?.method === 'POST') {
        return Promise.resolve(new Response(JSON.stringify({
          statusCode: 409,
          message: 'This review has already been replied to',
        }), { status: 409 }));
      }
      return Promise.resolve(response(reviewsPage([review()])));
    });
    mount();

    fireEvent.change(await screen.findByRole('textbox', { name: "Reply to Mona Adel's review" }), {
      target: { value: 'A second reply' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send reply to Mona Adel' }));

    expect(await screen.findByText('This review has already been replied to')).toBeInTheDocument();
  });

  it('shows the existing reply without offering another reply form', async () => {
    fetchMock.mockResolvedValue(response(reviewsPage([
      review({ reply: 'Thanks for your feedback!' }),
    ])));
    mount();

    expect(await screen.findByText('Thanks for your feedback!')).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: "Reply to Mona Adel's review" })).not.toBeInTheDocument();
  });

  it('shows an empty state when the hotel has no reviews', async () => {
    fetchMock.mockResolvedValue(response(reviewsPage([])));
    mount();

    expect(await screen.findByText('No reviews yet')).toBeInTheDocument();
  });

  it('paginates the hotel review list', async () => {
    fetchMock.mockImplementation((input: RequestInfo | URL) => {
      const requestUrl = new URL(String(input), 'http://localhost');
      const page = Number(requestUrl.searchParams.get('page'));
      return Promise.resolve(response(reviewsPage(
        [review({ id: `review-${page}`, authorName: `Guest ${page}` })],
        2,
        11,
        page,
      )));
    });
    mount();

    expect(await screen.findByText('Guest 1')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Next page' }));

    expect(await screen.findByText('Guest 2')).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([input]) =>
      new URL(String(input), 'http://localhost').searchParams.get('page') === '2',
    )).toBe(true);
  });

  it('shows a retry action after the review list fails to load', async () => {
    fetchMock
      .mockResolvedValueOnce(new Response(JSON.stringify({ message: 'Service unavailable' }), { status: 503 }))
      .mockResolvedValueOnce(response(reviewsPage([review()])));
    mount();

    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));

    expect(await screen.findByText('Mona Adel')).toBeInTheDocument();
  });
});
