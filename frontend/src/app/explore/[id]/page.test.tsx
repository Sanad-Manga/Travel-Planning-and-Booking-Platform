import { screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiError, json, mountWithProviders, page } from '@/features/itineraries/testing';

const notFound = vi.fn(() => {
  throw new Error('NEXT_NOT_FOUND');
});
vi.mock('next/navigation', () => ({ notFound: () => notFound(), useRouter: () => ({ push: vi.fn() }) }));
vi.mock('@/components/ToastProvider', () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock('@/components/AuthProvider', () => ({ useAuth: () => ({ user: null, loading: false }) }));

const { default: PublicItineraryPage, generateMetadata, generateStaticParams, revalidate } = await import('./page');

const trip = {
  id: 'p1',
  title: 'Nile week',
  countryCodes: ['EG'],
  startDate: '2026-12-20',
  author: { id: 'u2', name: 'Alice Author' },
  days: [
    {
      id: 'd1',
      dayNumber: 1,
      date: '2026-12-20',
      cityId: 'cairo',
      notes: 'Museum first',
      activities: [
        {
          id: 'x1',
          itineraryId: 'p1',
          dayId: 'd1',
          name: 'Pyramids of Giza',
          description: '',
          time: '08:30',
          costCents: 3500,
          currency: 'USD',
          images: [{ id: 'i1', url: '/uploads/i1.png' }],
        },
      ],
    },
    { id: 'd2', dayNumber: 2, date: '2026-12-21', cityId: 'luxor', notes: '', activities: [] },
  ],
  budget: {
    itineraryId: 'p1',
    platformCurrency: 'USD',
    totals: [
      {
        currency: 'USD',
        totalCents: 5000,
        byCategory: [
          { category: 'FOOD', totalCents: 1500 },
          { category: 'ACCOMMODATION', totalCents: 0 },
          { category: 'ACTIVITIES', totalCents: 3500 },
        ],
        byDay: [{ dayId: 'd1', dayNumber: 1, date: '2026-12-20', totalCents: 5000 }],
      },
    ],
  },
  clonedFrom: { itineraryId: 'o1', authorId: 'u3', authorName: 'Omar Original' },
  updatedAt: '2026-11-20T10:00:00.000Z',
};

const fetchMock = vi.fn();
let publicAnswer: () => Response;
beforeEach(() => {
  notFound.mockClear();
  publicAnswer = () => json(trip);
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string) => {
    if (url.includes('/api/countries')) return Promise.resolve(json(page([{ code: 'EG', name: 'Egypt' }])));
    if (url.includes('/api/cities')) return Promise.resolve(json(page([{ cityId: 'cairo', name: 'Cairo' }, { cityId: 'luxor', name: 'Luxor' }])));
    return Promise.resolve(publicAnswer());
  });
  vi.stubGlobal('fetch', fetchMock);
});

const params = { params: Promise.resolve({ id: 'p1' }) };
const render = async () => mountWithProviders(await PublicItineraryPage(params));

describe('/explore/[id] (ITN-21)', () => {
  it('is statically generated on first visit and refreshed every minute', () => {
    expect(revalidate).toBe(60);
    expect(generateStaticParams()).toEqual([]);
  });

  it('has a title, a description and sharing data', async () => {
    const meta = await generateMetadata(params);
    expect(meta.title).toBe('Nile week | Explore | Travel Planning and Booking Platform');
    expect(meta.description).toBe('A 2-day trip to Egypt, shared by Alice Author.');
    expect(meta.alternates).toEqual({ canonical: '/explore/p1' });
    expect(meta.openGraph).toMatchObject({ title: 'Nile week', description: meta.description });
  });

  it('shows the author, the original author, the days with activities and the budget, all read-only', async () => {
    await render();
    expect(screen.getByRole('heading', { level: 1, name: 'Nile week' })).toBeInTheDocument();
    expect(screen.getByText(/By Alice Author/)).toBeInTheDocument();
    expect(screen.getByText(/Based on a trip by Omar Original/)).toBeInTheDocument();
    const first = screen.getByRole('heading', { name: 'Day 1 · Cairo · 20 Dec 2026' }).closest('article')!;
    expect(first).toHaveTextContent('Museum first');
    expect(first).toHaveTextContent('08:30');
    expect(first).toHaveTextContent('Pyramids of Giza');
    expect(first).toHaveTextContent('$35.00');
    expect(within(first).getByAltText('Pyramids of Giza, photo 1')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Day 2 · Luxor · 21 Dec 2026' })).toBeInTheDocument();
    const budget = screen.getByRole('region', { name: 'Budget' });
    expect(budget).toHaveTextContent('$50.00');
    expect(budget).toHaveTextContent('Food');
    expect(budget).toHaveTextContent('Activities');
    expect(budget).not.toHaveTextContent('Accommodation');
    expect(screen.queryByRole('button', { name: /Edit|Delete|Add/ })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clone to my itineraries' })).toBeInTheDocument();
  });

  it("links to the author's public page (BLG-12)", async () => {
    await render();
    expect(screen.getByRole('link', { name: 'More from Alice Author' })).toHaveAttribute('href', '/authors/u2');
  });

  it('says when there are no costs yet', async () => {
    publicAnswer = () => json({ ...trip, budget: { ...trip.budget, totals: [] } });
    await render();
    expect(screen.getByRole('region', { name: 'Budget' })).toHaveTextContent('No costs have been added.');
  });

  it('answers not found for a trip that is not public', async () => {
    publicAnswer = () => apiError(404, 'Itinerary not found');
    await expect(PublicItineraryPage(params)).rejects.toThrow('NEXT_NOT_FOUND');
  });
});
