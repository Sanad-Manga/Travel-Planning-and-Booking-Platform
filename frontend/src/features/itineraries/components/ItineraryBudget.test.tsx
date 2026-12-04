import { fireEvent, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { apiError, cities, countries, dayOf, json, mountWithProviders, page, tripWith } from '../testing';
import { ItineraryBudget } from './ItineraryBudget';

const toast = { success: vi.fn(), error: vi.fn() };
vi.mock('@/components/ToastProvider', () => ({ useToast: () => toast }));

const currencies = page([{ code: 'EGP' }, { code: 'USD' }]);

type Entry = Record<string, string | number>;
const fetchMock = vi.fn();
let days: ReturnType<typeof dayOf>[];
let budgets: Entry[];
let transport: Entry[];
let writeError: (() => Response) | null;
let tripError: (() => Response) | null;
let summaryError: (() => Response) | null;
let converted: { currency: string; totalCents: number; rateDate: string } | undefined;
let unavailable: string | undefined;

const trip = () => ({ ...tripWith(days), budgets, transportCosts: transport });

/** A small stand-in for the backend's summary: one block per currency, as GET budget-summary answers. */
function summary() {
  const costs = [...budgets, ...transport.map((entry) => ({ ...entry, category: 'INTERCITY_TRANSPORT' }))] as Entry[];
  const codes = [...new Set(costs.map((cost) => String(cost.currency)))].sort((a) => (a === 'USD' ? -1 : 1));
  const sum = (rows: Entry[]) => rows.reduce((total, row) => total + Number(row.amountCents), 0);
  return {
    itineraryId: 'a1',
    platformCurrency: 'USD',
    convertedTotal: converted,
    ...(unavailable ? { convertedUnavailable: true, convertedUnavailableReason: unavailable } : {}),
    totals: codes.map((currency) => {
      const own = costs.filter((cost) => cost.currency === currency);
      return {
        currency,
        totalCents: sum(own),
        byCategory: ['FOOD', 'ACCOMMODATION', 'IN_CITY_TRANSPORT', 'ACTIVITIES', 'INTERCITY_TRANSPORT'].map((category) => ({
          category,
          totalCents: sum(own.filter((cost) => cost.category === category)),
        })),
        byDay: tripWith(days).days.map((day) => ({ dayId: day.id, dayNumber: day.dayNumber, date: day.date, totalCents: sum(own.filter((cost) => cost.dayId === day.id)) })),
      };
    }),
  };
}

beforeEach(() => {
  days = [dayOf('d1', 'cairo'), dayOf('d2', 'dubai')];
  budgets = [{ id: 'b1', itineraryId: 'a1', dayId: 'd1', category: 'FOOD', amountCents: 2500, currency: 'USD' }];
  transport = [{ id: 't1', itineraryId: 'a1', dayId: 'd2', mode: 'FLIGHT', fromCityId: 'cairo', toCityId: 'dubai', amountCents: 18000, currency: 'EGP' }];
  writeError = tripError = summaryError = null;
  converted = unavailable = undefined;
  toast.success.mockReset();
  toast.error.mockReset();
  fetchMock.mockReset();
  fetchMock.mockImplementation((url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    if (url.startsWith('/api/countries')) return Promise.resolve(json(countries));
    if (url.startsWith('/api/cities')) return Promise.resolve(json(cities));
    if (url.startsWith('/api/currencies')) return Promise.resolve(json(currencies));
    if (method === 'GET') {
      if (url === '/api/itineraries/a1') return Promise.resolve(tripError ? tripError() : json(trip()));
      if (url === '/api/itineraries/a1/budget-summary') return Promise.resolve(summaryError ? summaryError() : json(summary()));
    }
    if (writeError) return Promise.resolve(writeError());
    const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    const added = url.match(/^\/api\/itineraries\/a1\/days\/(\w+)\/budgets$/);
    if (added && method === 'POST') {
      budgets = [...budgets, { id: 'b2', itineraryId: 'a1', dayId: added[1], ...body }];
      return Promise.resolve(json({}, 201));
    }
    if (url === '/api/itineraries/a1/transport-costs' && method === 'POST') {
      transport = [...transport, { id: 't2', itineraryId: 'a1', ...body }];
      return Promise.resolve(json({}, 201));
    }
    const [, kind, id] = url.match(/^\/api\/(budgets|transport-costs)\/(\w+)$/) ?? [];
    if (kind) {
      const apply = (rows: Entry[]) => (method === 'DELETE' ? rows.filter((row) => row.id !== id) : rows.map((row) => (row.id === id ? { ...row, ...body } : row)));
      if (kind === 'budgets') budgets = apply(budgets);
      else transport = apply(transport);
      return Promise.resolve(method === 'DELETE' ? new Response(null, { status: 204 }) : json({}));
    }
    return Promise.resolve(apiError(404, 'Not found'));
  });
  vi.stubGlobal('fetch', fetchMock);
});

const writes = () => fetchMock.mock.calls.filter(([, init]) => init?.method && init.method !== 'GET');
const bodyOf = (index: number) => JSON.parse(String(writes()[index][1].body));
const mount = () => mountWithProviders(<ItineraryBudget id="a1" />);
const section = (name: string) => screen.findByRole('region', { name });
const form = (name: string) => screen.getByRole('form', { name });
const click = (name: string | RegExp, scope: HTMLElement = document.body) => userEvent.click(within(scope).getByRole('button', { name }));

async function pick(scope: HTMLElement, label: RegExp, option: string) {
  const picker = within(scope).getByRole('combobox', { name: label });
  fireEvent.focus(picker);
  fireEvent.change(picker, { target: { value: option } });
  // Scoped to the picker's own list: the day dropdown has options naming cities too.
  fireEvent.mouseDown(await within(await within(scope).findByRole('listbox')).findByRole('option', { name: new RegExp(option) }));
}
const select = (scope: HTMLElement, label: RegExp, option: string | RegExp) =>
  userEvent.selectOptions(within(scope).getByRole('combobox', { name: label }), within(scope).getByRole('option', { name: option }));
const amountBox = (scope: HTMLElement) => within(scope).getByRole('textbox', { name: /Amount/ });
const type = async (scope: HTMLElement, text: string) => {
  await userEvent.clear(amountBox(scope));
  await userEvent.type(amountBox(scope), text);
};

describe('ItineraryBudget: what is shown (ITN-14, ITN-16)', () => {
  it('shows the trip title, the tabs with Budget current, and both kinds of entry', async () => {
    mount();
    expect(await screen.findByRole('heading', { level: 1, name: 'Two weeks in Egypt' })).toBeInTheDocument();
    const tabs = screen.getByRole('navigation', { name: 'Itinerary sections' });
    expect(within(tabs).getByRole('link', { name: 'Budget' })).toHaveAttribute('aria-current', 'page');
    expect(within(tabs).getByRole('link', { name: 'Days' })).toHaveAttribute('href', '/itineraries/a1');
    const entries = await section('Budget entries');
    expect(entries).toHaveTextContent('Day 1 · 20 Dec 2026');
    expect(entries).toHaveTextContent('Food');
    expect(entries).toHaveTextContent('$25.00');
    const trips = await section('Transport costs');
    expect(trips).toHaveTextContent('Flight');
    expect(await within(trips).findByText('Cairo to Dubai')).toBeInTheDocument();
    expect(trips).toHaveTextContent(/EGP\s180\.00/);
  });

  it('totals each currency on its own, by category and by day', async () => {
    mount();
    const usd = await section('Total in USD');
    expect(within(usd).getByText('Total: $25.00')).toBeInTheDocument();
    const byCategory = within(usd).getByRole('table', { name: 'USD by category' });
    expect(within(byCategory).getByRole('row', { name: /Food.*\$25\.00/ })).toBeInTheDocument();
    expect(within(byCategory).getByRole('row', { name: /Intercity transport.*\$0\.00/ })).toBeInTheDocument();
    const byDay = within(usd).getByRole('table', { name: 'USD by day' });
    expect(within(byDay).getByRole('row', { name: /Day 2.*\$0\.00/ })).toBeInTheDocument();
    expect(await section('Total in EGP')).toHaveTextContent(/Total: EGP\s180\.00/);
  });

  it("shows the total converted into the traveller's currency, with the rate date (ITN-18)", async () => {
    converted = { currency: 'EUR', totalCents: 5210, rateDate: '2026-12-03' };
    mount();
    const total = await section('Converted total');
    expect(within(total).getByRole('heading', { name: 'Converted total in EUR' })).toBeInTheDocument();
    expect(within(total).getByText('Total: €52.10')).toBeInTheDocument();
    expect(within(total).getByText('Exchange rate date: 03 Dec 2026')).toBeInTheDocument();
    expect(await section('Total in EGP')).toHaveTextContent(/Total: EGP\s180\.00/);
  });

  it('shows no converted total or rate date when every cost is already in that currency (ITN-18)', async () => {
    transport = [];
    converted = { currency: 'USD', totalCents: 2500, rateDate: '2026-12-04' };
    mount();
    await section('Total in USD');
    expect(screen.queryByRole('region', { name: 'Converted total' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Exchange rate date/)).not.toBeInTheDocument();
  });

  it('keeps the original amounts with a note when no rate is usable, and retries (ITN-18)', async () => {
    unavailable = 'Exchange rates for a total in EUR are not available right now.';
    mount();
    expect(await screen.findByText(unavailable)).toBeInTheDocument();
    expect(await section('Total in USD')).toHaveTextContent('Total: $25.00');
    expect(await section('Total in EGP')).toHaveTextContent(/Total: EGP\s180\.00/);
    expect(screen.queryByRole('region', { name: 'Converted total' })).not.toBeInTheDocument();
    unavailable = undefined;
    converted = { currency: 'EUR', totalCents: 5210, rateDate: '2026-12-03' };
    await click('Try again');
    expect(await section('Converted total')).toHaveTextContent('Total: €52.10');
    expect(screen.queryByText(/are not available right now/)).not.toBeInTheDocument();
  });

  it('shows empty states when nothing has a cost yet', async () => {
    budgets = [];
    transport = [];
    mount();
    expect(await screen.findByText('No costs yet')).toBeInTheDocument();
    expect(screen.getByText('No budget entries yet')).toBeInTheDocument();
    expect(screen.getByText('No transport costs yet')).toBeInTheDocument();
  });

  it('asks for a day first when the trip has none, and offers no entry forms', async () => {
    days = [];
    budgets = [];
    transport = [];
    mount();
    expect(await screen.findByText('Add a day first')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Go to days' })).toHaveAttribute('href', '/itineraries/a1');
    expect(screen.queryByRole('button', { name: /^Add/ })).not.toBeInTheDocument();
  });

  it('shows a loading state first', () => {
    fetchMock.mockImplementation(() => new Promise(() => {}));
    mount();
    expect(screen.getByText('Loading budget')).toBeInTheDocument();
  });

  it('offers to try again when the itinerary cannot be loaded', async () => {
    tripError = () => apiError(500, 'boom');
    mount();
    expect(await screen.findByRole('alert')).toHaveTextContent('Something went wrong on our side.');
    tripError = null;
    await click('Try again');
    expect(await section('Budget entries')).toBeInTheDocument();
  });

  it('says so when the itinerary is not found', async () => {
    tripError = () => apiError(404, 'Itinerary not found');
    mount();
    expect(await screen.findByText(/Itinerary not found/i)).toBeInTheDocument();
  });

  it('keeps the entries usable when only the totals fail, and retries them', async () => {
    summaryError = () => apiError(500, 'rates down');
    mount();
    expect(await screen.findByText('Budget totals could not be loaded.')).toBeInTheDocument();
    expect(await section('Budget entries')).toHaveTextContent('$25.00');
    summaryError = null;
    await click('Try again');
    expect(await section('Total in USD')).toBeInTheDocument();
  });
});

describe('ItineraryBudget: budget entries (ITN-14)', () => {
  const openAdd = async () => {
    mount();
    await section('Total in USD');
    await click('Add budget entry');
    return form('Add a budget entry');
  };

  it('adds an entry to the chosen day in whole cents, in the platform currency by default', async () => {
    const add = await openAdd();
    await select(add, /Day/, /Day 2/);
    await select(add, /Category/, 'Accommodation');
    await type(add, '99.9');
    await click('Add entry', add);
    expect(await within(await section('Budget entries')).findByText('$99.90')).toBeInTheDocument();
    expect(writes()[0][0]).toBe('/api/itineraries/a1/days/d2/budgets');
    expect(bodyOf(0)).toEqual({ category: 'ACCOMMODATION', amountCents: 9990, currency: 'USD' });
    expect(toast.success).toHaveBeenCalledWith('Budget entry added.');
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(await within(await section('Total in USD')).findByText('Total: $124.90')).toBeInTheDocument();
  });

  it('refuses a negative amount without calling the backend', async () => {
    const add = await openAdd();
    await select(add, /Day/, /Day 1/);
    await select(add, /Category/, 'Food');
    await type(add, '-5');
    await click('Add entry', add);
    expect(amountBox(add)).toHaveAccessibleDescription(/Enter an amount of 0 or more/);
    expect(writes()).toHaveLength(0);
  });

  it('names every missing choice', async () => {
    const add = await openAdd();
    await click('Add entry', add);
    expect(within(add).getByText('Choose a day.')).toBeInTheDocument();
    expect(within(add).getByText('Choose a category.')).toBeInTheDocument();
    expect(writes()).toHaveLength(0);
  });

  it("puts the backend's field errors on the fields", async () => {
    writeError = () =>
      apiError(400, 'Validation failed', [
        { field: 'currency', message: 'unsupported currency: USD' },
        { field: 'amountCents', message: 'amountCents must not be negative' },
      ]);
    const add = await openAdd();
    await select(add, /Day/, /Day 1/);
    await select(add, /Category/, 'Food');
    await type(add, '1');
    await click('Add entry', add);
    expect(await within(add).findByText('unsupported currency: USD')).toBeInTheDocument();
    expect(amountBox(add)).toHaveAccessibleDescription(/must not be negative/);
    expect(amountBox(add)).toHaveValue('1');
  });

  it('shows an error that belongs to no field above the buttons', async () => {
    writeError = () => apiError(500, 'boom');
    const add = await openAdd();
    await select(add, /Day/, /Day 1/);
    await select(add, /Category/, 'Food');
    await type(add, '1');
    await click('Add entry', add);
    expect(await within(add).findByRole('alert')).toHaveTextContent('Something went wrong on our side.');
  });

  it('edits an entry without sending the day, which cannot change', async () => {
    mount();
    await section('Total in USD');
    await click('Edit budget entry: Food, day 1, $25.00');
    const edit = form('Edit budget entry');
    expect(amountBox(edit)).toHaveValue('25.00');
    expect(within(edit).queryByRole('combobox', { name: /Day/ })).not.toBeInTheDocument();
    await type(edit, '0');
    await pick(edit, /Currency/, 'EGP');
    await click('Save entry', edit);
    expect(await screen.findByRole('button', { name: /Edit budget entry: Food, day 1, EGP\s0\.00/ })).toBeInTheDocument();
    expect(writes()[0][0]).toBe('/api/budgets/b1');
    expect(writes()[0][1].method).toBe('PATCH');
    expect(bodyOf(0)).toEqual({ category: 'FOOD', amountCents: 0, currency: 'EGP' });
    expect(toast.success).toHaveBeenCalledWith('Budget entry saved.');
  });

  it('closes the form on cancel and puts the keyboard back on the Edit button', async () => {
    mount();
    await section('Total in USD');
    await click('Edit budget entry: Food, day 1, $25.00');
    await click('Cancel', form('Edit budget entry'));
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Edit budget entry: Food, day 1, $25.00' })).toHaveFocus();
    expect(writes()).toHaveLength(0);
  });

  it('deletes only after confirming', async () => {
    mount();
    await section('Total in USD');
    await click('Delete budget entry: Food, day 1, $25.00');
    await click('Keep entry', screen.getByRole('alertdialog'));
    expect(writes()).toHaveLength(0);
    await click('Delete budget entry: Food, day 1, $25.00');
    await click('Delete entry', screen.getByRole('alertdialog'));
    expect(await screen.findByText('No budget entries yet')).toBeInTheDocument();
    expect(writes()[0][0]).toBe('/api/budgets/b1');
    expect(toast.success).toHaveBeenCalledWith('Budget entry deleted.');
  });

  it('closes the form and re-reads when the entry being edited is already gone', async () => {
    mount();
    await section('Total in USD');
    await click('Edit budget entry: Food, day 1, $25.00');
    writeError = () => apiError(404, 'Budget entry not found');
    budgets = [];
    await click('Save entry', form('Edit budget entry'));
    expect(await screen.findByText('No budget entries yet')).toBeInTheDocument();
    expect(screen.queryByRole('form')).not.toBeInTheDocument();
    expect(toast.error).toHaveBeenCalled();
  });

  it('reports a failed delete and keeps the entry', async () => {
    writeError = () => apiError(500, 'boom');
    mount();
    await section('Total in USD');
    await click('Delete budget entry: Food, day 1, $25.00');
    await click('Delete entry', screen.getByRole('alertdialog'));
    await vi.waitFor(() => expect(toast.error).toHaveBeenCalled());
    expect(screen.getByRole('button', { name: 'Delete budget entry: Food, day 1, $25.00' })).toBeInTheDocument();
    expect(toast.success).not.toHaveBeenCalled();
  });
});

describe('ItineraryBudget: transport costs (ITN-16)', () => {
  it('adds a transport cost with every field', async () => {
    mount();
    await section('Total in USD');
    await click('Add transport cost');
    const add = form('Add a transport cost');
    await select(add, /Mode/, 'Train');
    await select(add, /Day/, /Day 1/);
    await pick(add, /From city/, 'Dubai');
    await pick(add, /To city/, 'Cairo');
    await type(add, '12.34');
    await pick(add, /Currency/, 'EGP');
    await click('Add transport cost', add);
    expect(await screen.findByText('Dubai to Cairo')).toBeInTheDocument();
    expect(writes()[0][0]).toBe('/api/itineraries/a1/transport-costs');
    expect(bodyOf(0)).toEqual({ mode: 'TRAIN', dayId: 'd1', fromCityId: 'dubai', toCityId: 'cairo', amountCents: 1234, currency: 'EGP' });
    expect(toast.success).toHaveBeenCalledWith('Transport cost added.');
  });

  it('names every missing choice', async () => {
    mount();
    await section('Total in USD');
    await click('Add transport cost');
    const add = form('Add a transport cost');
    await click('Add transport cost', add);
    for (const message of ['Choose a mode.', 'Choose a day.', 'Choose the departure city.', 'Choose the arrival city.']) {
      expect(within(add).getByText(message)).toBeInTheDocument();
    }
    expect(writes()).toHaveLength(0);
  });

  it('edits a cost, including moving it to another day', async () => {
    mount();
    await section('Total in USD');
    await click(/Edit transport cost: Flight, day 2/);
    const edit = form('Edit transport cost');
    expect(amountBox(edit)).toHaveValue('180.00');
    await select(edit, /Day/, /Day 1/);
    await click('Save transport cost', edit);
    expect(await screen.findByRole('button', { name: /Edit transport cost: Flight, day 1/ })).toBeInTheDocument();
    expect(writes()[0][0]).toBe('/api/transport-costs/t1');
    expect(bodyOf(0)).toEqual({ mode: 'FLIGHT', dayId: 'd1', fromCityId: 'cairo', toCityId: 'dubai', amountCents: 18000, currency: 'EGP' });
  });

  it("puts the backend's city and day errors on those fields", async () => {
    writeError = () =>
      apiError(400, 'Validation failed', [
        { field: 'toCityId', message: 'unknown city: dubai' },
        { field: 'dayId', message: 'dayId must be a day of this itinerary' },
      ]);
    mount();
    await section('Total in USD');
    await click(/Edit transport cost: Flight, day 2/);
    const edit = form('Edit transport cost');
    await click('Save transport cost', edit);
    expect(await within(edit).findByText('unknown city: dubai')).toBeInTheDocument();
    expect(within(edit).getByRole('combobox', { name: /Day/ })).toHaveAccessibleDescription('dayId must be a day of this itinerary');
  });

  it('deletes after confirming', async () => {
    mount();
    await section('Total in USD');
    await click(/Delete transport cost: Flight, day 2/);
    await click('Delete entry', screen.getByRole('alertdialog'));
    expect(await screen.findByText('No transport costs yet')).toBeInTheDocument();
    expect(writes()[0][0]).toBe('/api/transport-costs/t1');
    expect(toast.success).toHaveBeenCalledWith('Transport cost deleted.');
  });

  it('keeps only one form open at a time', async () => {
    mount();
    await section('Total in USD');
    await click('Add budget entry');
    await click('Add transport cost');
    expect(screen.getAllByRole('form')).toHaveLength(1);
    expect(form('Add a transport cost')).toBeInTheDocument();
  });
});

describe('ItineraryBudget: slow, failed and outdated requests', () => {
  /** Holds the next write open until `release` is called. */
  function holdWrites() {
    const answer = fetchMock.getMockImplementation()!;
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    fetchMock.mockImplementation((url: string, init?: RequestInit) => (init?.method && init.method !== 'GET' ? gate.then(() => answer(url, init)) : answer(url, init)));
    return () => release();
  }

  it('does not let another form or Cancel interrupt a save that is running', async () => {
    mount();
    await section('Total in USD');
    await click('Edit budget entry: Food, day 1, $25.00');
    const release = holdWrites();
    const edit = form('Edit budget entry');
    await click('Save entry', edit);
    await click('Cancel', edit);
    expect(form('Edit budget entry')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Add transport cost' })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Edit transport cost: Flight/ })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Delete budget entry: Food/ })).toBeDisabled();
    release();
    await vi.waitFor(() => expect(screen.queryByRole('form')).not.toBeInTheDocument());
    expect(screen.getByRole('button', { name: 'Add transport cost' })).toBeEnabled();
    expect(writes()).toHaveLength(1);
  });

  it('re-reads the days when the backend says the chosen day is gone', async () => {
    mount();
    await section('Total in USD');
    await click(/Edit transport cost: Flight, day 2/);
    const edit = form('Edit transport cost');
    days = [dayOf('d1', 'cairo')];
    writeError = () => apiError(400, 'Validation failed', [{ field: 'dayId', message: 'dayId must be a day of this itinerary' }]);
    await click('Save transport cost', edit);
    const dayBox = within(edit).getByRole('combobox', { name: /Day/ });
    await vi.waitFor(() => expect(within(dayBox).queryByRole('option', { name: /Day 2/ })).not.toBeInTheDocument());
    expect(dayBox).toHaveValue('');
    expect(dayBox).toHaveAccessibleDescription('dayId must be a day of this itinerary');
  });

  it('keeps the keyboard in the section after deleting a row while its add form is open', async () => {
    mount();
    await section('Total in USD');
    await click('Add budget entry');
    await click('Delete budget entry: Food, day 1, $25.00');
    await click('Delete entry', screen.getByRole('alertdialog'));
    await screen.findByText('No budget entries yet');
    expect(screen.getByRole('heading', { name: 'Budget entries' })).toHaveFocus();
  });

  it('keeps the keyboard in the section when the deleted row was already gone', async () => {
    mount();
    await section('Total in USD');
    writeError = () => apiError(404, 'Budget entry not found');
    await click('Delete budget entry: Food, day 1, $25.00');
    budgets = [];
    await click('Delete entry', screen.getByRole('alertdialog'));
    await screen.findByText('No budget entries yet');
    expect(screen.getByRole('button', { name: 'Add budget entry' })).toHaveFocus();
  });

  it('says the totals are out of date when they cannot be refreshed after a change', async () => {
    mount();
    await section('Total in USD');
    summaryError = () => apiError(500, 'rates down');
    await click('Delete budget entry: Food, day 1, $25.00');
    await click('Delete entry', screen.getByRole('alertdialog'));
    expect(await screen.findByText('Budget totals could not be refreshed, so they may be out of date.')).toBeInTheDocument();
  });
});
