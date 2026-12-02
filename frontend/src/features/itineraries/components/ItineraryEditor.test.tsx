import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiError, cities, countries, dayOf, json, mountWithProviders, tripWith } from '../testing';
import { ItineraryEditor } from './ItineraryEditor';

const toast = { success: vi.fn(), error: vi.fn() };
vi.mock('@/components/ToastProvider', () => ({ useToast: () => toast }));

const fetchMock = vi.fn();
type Day = ReturnType<typeof dayOf>;
let days: Day[];
let writeError: (() => Response) | null;

/** What the backend would answer for the current days: numbers, dates and city groups are derived. */
const current = () => tripWith(days);

beforeEach(() => {
  days = [dayOf('d1', 'cairo', 'Pyramids'), dayOf('d2', 'cairo'), dayOf('d3', 'dubai', 'Old town')];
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
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    if (url === '/api/itineraries/a1/days' && method === 'POST') {
      days = [...days, dayOf('d4', body.cityId, body.notes)];
      return Promise.resolve(json({}, 201));
    }
    if (url === '/api/itineraries/a1/days/reorder' && method === 'PATCH') {
      const moved = days.find((day) => day.id === body.dayId)!;
      days = days.filter((day) => day !== moved);
      days.splice(body.position - 1, 0, moved);
      return Promise.resolve(json(current()));
    }
    const dayId = url.startsWith('/api/itineraries/a1/days/') ? url.split('/').pop() : undefined;
    if (dayId && method === 'PATCH') {
      days = days.map((day) => (day.id === dayId ? { ...day, ...body } : day));
      return Promise.resolve(json({}));
    }
    if (dayId && method === 'DELETE') {
      days = days.filter((day) => day.id !== dayId);
      return Promise.resolve(new Response(null, { status: 204 }));
    }
    if (url === '/api/itineraries/a1') return Promise.resolve(json(current()));
    return Promise.resolve(apiError(404, 'Not found'));
  });
  vi.stubGlobal('fetch', fetchMock);
});

const writes = () => fetchMock.mock.calls.filter(([, init]) => init?.method && init.method !== 'GET');
const bodyOf = (index: number) => JSON.parse(String(writes()[index][1].body));
const mount = () => mountWithProviders(<ItineraryEditor id="a1" />);
const group = (name: RegExp) => screen.findByRole('region', { name });

async function chooseCity(scope: HTMLElement, name: string) {
  const picker = within(scope).getByRole('combobox', { name: /City/ });
  fireEvent.focus(picker);
  fireEvent.change(picker, { target: { value: name } });
  fireEvent.mouseDown(await within(scope).findByRole('option', { name: new RegExp(name) }));
}
const addForm = () => screen.getByRole('form', { name: 'Add a day' });

describe('ItineraryEditor (ITN-05, ITN-07, ITN-08, ITN-09)', () => {
  it('shows the trip, with consecutive days in one city grouped, counted, dated and budgeted', async () => {
    mount();
    expect(await screen.findByRole('heading', { level: 1, name: 'Two weeks in Egypt' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Edit details' })).toHaveAttribute('href', '/itineraries/a1/edit');
    const cairo = await group(/Cairo, days 1 to 2/);
    expect(cairo).toHaveTextContent('2 days');
    expect(cairo).toHaveTextContent('20 Dec 2026 to 21 Dec 2026');
    expect(await within(cairo).findByText(/\$30\.00/)).toBeInTheDocument();
    expect(within(cairo).getByRole('heading', { name: 'Day 1 · 20 Dec 2026' })).toBeInTheDocument();
    expect(within(cairo).getByText('Pyramids')).toBeInTheDocument();
    expect(await group(/Dubai, day 3/)).toHaveTextContent('1 day');
  });

  it('keeps two separate groups when a city comes back later (A, B, A)', async () => {
    days = [dayOf('d1', 'cairo'), dayOf('d2', 'dubai'), dayOf('d3', 'cairo')];
    mount();
    await group(/Cairo, day 1/);
    expect(screen.getAllByRole('region', { name: /Cairo, day/ })).toHaveLength(2);
  });

  it('says there are no days yet and still offers to add one', async () => {
    days = [];
    mount();
    expect(await screen.findByText('No days yet')).toBeInTheDocument();
    expect(addForm()).toBeInTheDocument();
  });

  it('needs a city before adding a day', async () => {
    mount();
    await group(/Dubai/);
    await userEvent.click(within(addForm()).getByRole('button', { name: 'Add day' }));
    expect(await screen.findByText('Choose a city.')).toBeInTheDocument();
    expect(writes()).toHaveLength(0);
  });

  it('adds a day with its city and notes, then empties the form', async () => {
    mount();
    await group(/Dubai/);
    await chooseCity(addForm(), 'Dubai');
    await userEvent.type(within(addForm()).getByLabelText('Notes'), 'Desert');
    await userEvent.click(within(addForm()).getByRole('button', { name: 'Add day' }));
    expect(await screen.findByText('Desert')).toBeInTheDocument();
    expect(writes()[0][0]).toBe('/api/itineraries/a1/days');
    expect(bodyOf(0)).toEqual({ cityId: 'dubai', notes: 'Desert' });
    await vi.waitFor(() => expect(within(addForm()).getByLabelText('Notes')).toHaveValue(''));
    expect(toast.success).toHaveBeenCalledWith('Day added.');
  });

  it("puts the backend's city error on the city field", async () => {
    writeError = () => apiError(400, 'Validation failed', [{ field: 'cityId', message: 'unknown city: dubai' }]);
    mount();
    await group(/Dubai/);
    await chooseCity(addForm(), 'Dubai');
    await userEvent.click(within(addForm()).getByRole('button', { name: 'Add day' }));
    expect(await screen.findByText('unknown city: dubai')).toBeInTheDocument();
  });

  it('stops at 60 days', async () => {
    days = Array.from({ length: 60 }, (_, index) => dayOf(`x${index}`, 'cairo'));
    mount();
    expect(await screen.findByText('This itinerary has 60 days, which is the most it can have.')).toBeInTheDocument();
    expect(screen.queryByRole('form', { name: 'Add a day' })).toBeNull();
  });

  it("edits a day's notes in place, and Cancel sends nothing", async () => {
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit day 1' }));
    await userEvent.click(within(screen.getByRole('form', { name: 'Edit day 1' })).getByRole('button', { name: 'Cancel' }));
    expect(writes()).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: 'Edit day 1' }));
    const form = screen.getByRole('form', { name: 'Edit day 1' });
    const notes = within(form).getByLabelText('Notes');
    expect(notes).toHaveValue('Pyramids');
    await userEvent.clear(notes);
    await userEvent.type(notes, 'Museum');
    await userEvent.click(within(form).getByRole('button', { name: 'Save day' }));
    expect(await screen.findByText('Museum')).toBeInTheDocument();
    expect(writes()[0][0]).toBe('/api/itineraries/a1/days/d1');
    expect(bodyOf(0)).toEqual({ cityId: 'cairo', notes: 'Museum' });
    expect(screen.queryByRole('form', { name: 'Edit day 1' })).toBeNull();
  });

  it('keeps what was typed in an open day editor when its city group is rebuilt', async () => {
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit day 2' }));
    await userEvent.type(within(screen.getByRole('form', { name: 'Edit day 2' })).getByLabelText('Notes'), 'Half typed');
    await userEvent.click(screen.getByRole('button', { name: 'Delete day 1' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete day' }));
    const rebuilt = await screen.findByRole('form', { name: 'Edit day 1' });
    expect(within(rebuilt).getByLabelText('Notes')).toHaveValue('Half typed');
  });

  it('forgets a cancelled draft', async () => {
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit day 1' }));
    await userEvent.type(within(screen.getByRole('form', { name: 'Edit day 1' })).getByLabelText('Notes'), ' and more');
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    await userEvent.click(screen.getByRole('button', { name: 'Edit day 1' }));
    expect(within(screen.getByRole('form', { name: 'Edit day 1' })).getByLabelText('Notes')).toHaveValue('Pyramids');
  });

  it('moves keyboard focus into the day editor and back to its Edit button', async () => {
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit day 1' }));
    expect(within(screen.getByRole('form', { name: 'Edit day 1' })).getByLabelText('Notes')).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Edit day 1' })).toHaveFocus();
    await userEvent.click(screen.getByRole('button', { name: 'Edit day 1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save day' }));
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Edit day 1' })).toHaveFocus());
  });

  it('does not take focus when the page first opens', async () => {
    mount();
    await group(/Dubai/);
    expect(document.body).toHaveFocus();
  });

  it('cannot be cancelled while a day is being saved', async () => {
    writeError = null;
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Edit day 1' }));
    const answers = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementation((url: string, init?: RequestInit) => (init?.method === 'PATCH' ? new Promise<Response>(() => undefined) : answers(url, init)));
    await userEvent.click(screen.getByRole('button', { name: 'Save day' }));
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();
  });

  it('says when the budget totals cannot be loaded, and retries', async () => {
    const answers = fetchMock.getMockImplementation()!;
    let broken = true;
    fetchMock.mockImplementation((url: string, init?: RequestInit) =>
      broken && url.endsWith('/budget-summary') ? Promise.resolve(apiError(500, 'Boom')) : answers(url, init),
    );
    mount();
    expect(await screen.findByText('Budget totals could not be loaded.')).toBeInTheDocument();
    expect(screen.queryByText(/Budget in/)).toBeNull();
    broken = false;
    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findAllByText(/Budget in USD/)).toHaveLength(2);
    expect(screen.queryByText('Budget totals could not be loaded.')).toBeNull();
  });

  it('deletes a day only after confirmation', async () => {
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Delete day 3' }));
    const dialog = screen.getByRole('alertdialog');
    expect(dialog).toHaveTextContent('Delete day 3?');
    expect(dialog).toHaveTextContent('cannot be undone');
    await userEvent.click(within(dialog).getByRole('button', { name: 'Keep day' }));
    expect(writes()).toHaveLength(0);

    await userEvent.click(screen.getByRole('button', { name: 'Delete day 3' }));
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Delete day' }));
    await vi.waitFor(() => expect(screen.queryByRole('region', { name: /Dubai/ })).toBeNull());
    expect(writes()[0][0]).toBe('/api/itineraries/a1/days/d3');
  });

  it('moves a day, keeps focus on that day and says where it went', async () => {
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Move day 3 up' }));
    await group(/Dubai, day 2/);
    expect(bodyOf(0)).toEqual({ dayId: 'd3', position: 2 });
    await vi.waitFor(() => expect(screen.getByRole('button', { name: 'Move day 2 up' })).toHaveFocus());
    expect(toast.success).toHaveBeenCalledWith('Moved to day 2.');
  });

  it('cannot move the first day up or the last day down', async () => {
    mount();
    expect(await screen.findByRole('button', { name: 'Move day 1 up' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move day 3 down' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Move day 1 down' })).toBeEnabled();
  });

  it('says why when a move fails', async () => {
    writeError = () => apiError(500, 'Boom');
    mount();
    await userEvent.click(await screen.findByRole('button', { name: 'Move day 2 down' }));
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalledWith(expect.stringContaining('Something went wrong on our side.')));
  });

  it('says so when the itinerary is missing or belongs to someone else', async () => {
    fetchMock.mockImplementation(() => Promise.resolve(apiError(404, 'Itinerary not found')));
    mount();
    expect(await screen.findByText('We couldn’t find that itinerary.')).toBeInTheDocument();
  });
});
