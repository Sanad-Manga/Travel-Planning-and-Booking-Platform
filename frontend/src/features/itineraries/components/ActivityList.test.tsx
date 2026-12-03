import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { Activity } from '../api';
import { activityOf, apiError, cities, countries, dayOf, json, mountWithProviders, tripWith } from '../testing';
import { ItineraryEditor } from './ItineraryEditor';

const toast = { success: vi.fn(), error: vi.fn() };
vi.mock('@/components/ToastProvider', () => ({ useToast: () => toast }));

const fetchMock = vi.fn();
let days: Array<ReturnType<typeof dayOf>>;
let writeError: (() => Response) | null;

const change = (activityId: string, update: (activity: Activity) => Activity | null) => {
  days = days.map((day) => ({
    ...day,
    activities: day.activities.flatMap((activity) => {
      if (activity.id !== activityId) return [activity];
      const next = update(activity);
      return next ? [next] : [];
    }),
  }));
};

beforeEach(() => {
  days = [
    dayOf('d1', 'cairo', '', [
      activityOf('act1', 'Pyramids of Giza', { time: '08:30', description: 'Go early', costCents: 3500 }),
      activityOf('act2', 'Walk by the Nile', { costCents: 0 }),
    ]),
    dayOf('d2', 'dubai'),
  ];
  writeError = null;
  toast.success.mockReset();
  toast.error.mockReset();
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    if (url.startsWith('/api/countries')) return Promise.resolve(json(countries));
    if (url.startsWith('/api/cities')) return Promise.resolve(json(cities));
    if (url === '/api/itineraries/a1/budget-summary') return Promise.resolve(json({ itineraryId: 'a1', platformCurrency: 'USD', totals: [] }));
    const method = init?.method;
    if (method && method !== 'GET' && writeError) return Promise.resolve(writeError());
    const body = typeof init?.body === 'string' ? JSON.parse(init.body) : undefined;
    const added = url.match(/^\/api\/itineraries\/a1\/days\/(\w+)\/activities$/);
    if (added && method === 'POST') {
      const activity = activityOf('act3', body.name, { ...body, dayId: added[1] });
      days = days.map((day) => (day.id === added[1] ? { ...day, activities: [...day.activities, activity] } : day));
      return Promise.resolve(json(activity, 201));
    }
    const image = url.match(/^\/api\/activities\/(\w+)\/images(?:\/(\w+))?$/);
    if (image && method === 'POST') {
      let updated: Activity | undefined;
      change(image[1], (activity) => (updated = { ...activity, images: [...activity.images, { id: 'img1', url: '/uploads/img1.png' }] }));
      return Promise.resolve(json(updated, 201));
    }
    if (image && method === 'DELETE') {
      change(image[1], (activity) => ({ ...activity, images: activity.images.filter(({ id }) => id !== image[2]) }));
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    const one = url.match(/^\/api\/activities\/(\w+)$/);
    if (one && method === 'PATCH') {
      change(one[1], (activity) => ({ ...activity, ...body }));
      return Promise.resolve(json({}));
    }
    if (one && method === 'DELETE') {
      change(one[1], () => null);
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    if (url === '/api/itineraries/a1') return Promise.resolve(json(tripWith(days)));
    return Promise.resolve(apiError(404, 'Not found'));
  });
  vi.stubGlobal('fetch', fetchMock);
});

const writes = () => fetchMock.mock.calls.filter(([, init]) => init?.method && init.method !== 'GET');
const bodyOf = (index: number) => JSON.parse(String(writes()[index][1].body));
const mount = () => mountWithProviders(<ItineraryEditor id="a1" />);
const activity = (name: string) => screen.findByRole('listitem', { name });
const click = (name: string) => userEvent.click(screen.getByRole('button', { name }));

describe('Activities (ITN-10, ITN-12)', () => {
  it('shows each activity under its day with time, description and cost', async () => {
    mount();
    const pyramids = await activity('Pyramids of Giza');
    expect(pyramids).toHaveTextContent('08:30');
    expect(pyramids).toHaveTextContent('Go early');
    expect(pyramids).toHaveTextContent('$35.00');
    expect(await activity('Walk by the Nile')).toHaveTextContent('$0.00');
  });

  it('says so when a day has no activities yet', async () => {
    mount();
    await activity('Pyramids of Giza');
    // Day 1 has activities and day 2 has none.
    expect(screen.getAllByText('No activities yet.')).toHaveLength(1);
  });

  it('adds an activity to the chosen day, sending the cost as cents', async () => {
    mount();
    await activity('Pyramids of Giza');
    await click('Add activity to day 2');
    const form = screen.getByRole('form', { name: 'Add activity to day 2' });
    expect(within(form).getByLabelText(/Name/)).toHaveFocus();
    await userEvent.type(within(form).getByLabelText(/Name/), 'Desert safari');
    fireEvent.change(within(form).getByLabelText('Time'), { target: { value: '16:00' } });
    await userEvent.type(within(form).getByLabelText(/Cost/), '19.99');
    await userEvent.click(within(form).getByRole('button', { name: 'Add activity' }));
    expect(await activity('Desert safari')).toHaveTextContent('$19.99');
    expect(writes()[0][0]).toBe('/api/itineraries/a1/days/d2/activities');
    expect(bodyOf(0)).toEqual({ name: 'Desert safari', description: '', time: '16:00', costCents: 1999 });
    expect(toast.success).toHaveBeenCalledWith('Activity added.');
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Add activity to day 2' })).toHaveFocus());
  });

  it('checks the form before sending anything', async () => {
    mount();
    await activity('Pyramids of Giza');
    await click('Add activity to day 1');
    const form = screen.getByRole('form', { name: 'Add activity to day 1' });
    await userEvent.type(within(form).getByLabelText(/Cost/), 'free');
    await userEvent.click(within(form).getByRole('button', { name: 'Add activity' }));
    expect(await within(form).findByText('Enter a name.')).toBeInTheDocument();
    expect(within(form).getByText(/Enter an amount like 12/)).toBeInTheDocument();
    expect(writes()).toHaveLength(0);
  });

  it("puts the backend's cost error on the cost box", async () => {
    writeError = () => apiError(400, 'Validation failed', [{ field: 'costCents', message: 'costCents must not be negative' }]);
    mount();
    await activity('Pyramids of Giza');
    await click('Edit activity Pyramids of Giza');
    await click('Save activity');
    expect(await screen.findByText('costCents must not be negative')).toBeInTheDocument();
    expect(screen.getByLabelText(/Cost/)).toHaveAttribute('aria-invalid', 'true');
  });

  it('edits an activity and clears its time and cost', async () => {
    mount();
    await activity('Pyramids of Giza');
    await click('Edit activity Pyramids of Giza');
    const form = screen.getByRole('form', { name: 'Edit activity Pyramids of Giza' });
    expect(within(form).getByLabelText(/Cost/)).toHaveValue('35');
    fireEvent.change(within(form).getByLabelText('Time'), { target: { value: '' } });
    await userEvent.clear(within(form).getByLabelText(/Cost/));
    await userEvent.click(within(form).getByRole('button', { name: 'Save activity' }));
    await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith('Activity saved.'));
    expect(writes()[0][0]).toBe('/api/activities/act1');
    expect(bodyOf(0)).toEqual({ name: 'Pyramids of Giza', description: 'Go early', time: null, costCents: null });
    expect(await activity('Pyramids of Giza')).not.toHaveTextContent('$35.00');
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Edit activity Pyramids of Giza' })).toHaveFocus());
  });

  it('keeps what was typed when moving a day rebuilds its card', async () => {
    mount();
    await activity('Pyramids of Giza');
    await click('Add activity to day 2');
    await userEvent.type(screen.getByLabelText(/^Name/), 'Half typed');
    fetchMock.mockImplementationOnce(() => {
      days = [days[1], days[0]];
      return Promise.resolve(json(tripWith(days)));
    });
    await click('Move day 1 down');
    await screen.findByRole('form', { name: 'Add activity to day 1' });
    expect(screen.getByLabelText(/^Name/)).toHaveValue('Half typed');
  });

  it('asks before deleting, and deletes only after confirming', async () => {
    mount();
    await activity('Pyramids of Giza');
    await click('Delete activity Pyramids of Giza');
    expect(await screen.findByRole('alertdialog')).toHaveTextContent('This cannot be undone.');
    await click('Keep activity');
    expect(writes()).toHaveLength(0);
    await click('Delete activity Pyramids of Giza');
    await click('Delete activity');
    await vi.waitFor(() => expect(screen.queryByRole('listitem', { name: 'Pyramids of Giza' })).not.toBeInTheDocument());
    expect(writes()[0][0]).toBe('/api/activities/act1');
    expect(toast.success).toHaveBeenCalledWith('Activity deleted.');
  });

  it('refreshes the list when the activity was already deleted elsewhere', async () => {
    mount();
    await activity('Pyramids of Giza');
    writeError = () => {
      change('act1', () => null);
      return apiError(404, 'Activity not found');
    };
    await click('Delete activity Pyramids of Giza');
    await click('Delete activity');
    await vi.waitFor(() => expect(screen.queryByRole('listitem', { name: 'Pyramids of Giza' })).not.toBeInTheDocument());
    expect(toast.error).toHaveBeenCalled();
  });

  it('uploads a photo from the edit form and shows it on the activity', async () => {
    mount();
    await activity('Pyramids of Giza');
    await click('Edit activity Pyramids of Giza');
    await userEvent.upload(screen.getByLabelText('Photos of Pyramids of Giza'), new File(['x'], 'giza.png', { type: 'image/png' }));
    expect(await screen.findByAltText('Photos of Pyramids of Giza preview 1')).toBeInTheDocument();
    expect(writes()[0][0]).toBe('/api/activities/act1/images');
    await click('Cancel');
    expect(await screen.findByAltText('Pyramids of Giza, photo 1')).toHaveAttribute('src', '/uploads/img1.png');
  });

  it('says photos come after saving, because a new activity has nowhere to put them yet', async () => {
    mount();
    await activity('Pyramids of Giza');
    await click('Add activity to day 2');
    expect(screen.getByText('You can add photos after saving, with Edit.')).toBeInTheDocument();
    expect(screen.queryByLabelText(/Photos of/)).not.toBeInTheDocument();
  });
});
