import type { BodyOf, ResponseOf, Schema } from '@/api/types';
import { api } from '@/lib/api';

export type ItineraryRow = ResponseOf<'/api/itineraries'>['items'][number];
export type Itinerary = Schema<'ItineraryResponseDto'>;
export type Visibility = Itinerary['visibility'];
export type CreateItineraryBody = BodyOf<'/api/itineraries', 'post'>;
export type UpdateItineraryBody = BodyOf<'/api/itineraries/{id}', 'patch'>;

export const ITINERARIES_PATH = '/api/itineraries';
export const itineraryPath = (id: string) => `${ITINERARIES_PATH}/${encodeURIComponent(id)}`;

/** ITN-01: a new itinerary is private until its owner shares it. */
export function createItinerary(body: CreateItineraryBody): Promise<Itinerary> {
  return api<Itinerary>(ITINERARIES_PATH, { method: 'POST', body });
}

/** ITN-01 (title, countries, start date) and ITN-20 (visibility). Send only what changes. */
export function updateItinerary(id: string, body: UpdateItineraryBody): Promise<Itinerary> {
  return api<Itinerary>(itineraryPath(id), { method: 'PATCH', body });
}

export function deleteItinerary(id: string): Promise<void> {
  return api<void>(itineraryPath(id), { method: 'DELETE' });
}

export type ItineraryDay = Itinerary['days'][number];
export type CityGroup = Itinerary['cityGroups'][number];
export type DayBody = BodyOf<'/api/itineraries/{id}/days', 'post'>;
export type BudgetSummary = Schema<'BudgetSummaryDto'>;

export type Activity = ItineraryDay['activities'][number];
export type CreateActivityBody = BodyOf<'/api/itineraries/{id}/days/{dayId}/activities', 'post'>;
export type UpdateActivityBody = BodyOf<'/api/activities/{id}', 'patch'>;

const activityPath = (activityId: string) => `/api/activities/${encodeURIComponent(activityId)}`;

/** ITN-10: add, edit and delete the activities of a day. */
export function addActivity(id: string, dayId: string, body: CreateActivityBody): Promise<Activity> {
  return api<Activity>(`${dayPath(id, dayId)}/activities`, { method: 'POST', body });
}

export function updateActivity(activityId: string, body: UpdateActivityBody): Promise<Activity> {
  return api<Activity>(activityPath(activityId), { method: 'PATCH', body });
}

export function deleteActivity(activityId: string): Promise<void> {
  return api<void>(activityPath(activityId), { method: 'DELETE' });
}

export const budgetSummaryPath =(id: string) => `${itineraryPath(id)}/budget-summary`;
const dayPath = (id: string, dayId: string) => `${itineraryPath(id)}/days/${encodeURIComponent(dayId)}`;

/** ITN-05: a new day goes at the end. Its number and date are derived by the backend. */
export function addDay(id: string, body: DayBody): Promise<unknown> {
  return api(`${itineraryPath(id)}/days`, { method: 'POST', body });
}

export function updateDay(id: string, dayId: string, body: DayBody): Promise<unknown> {
  return api(dayPath(id, dayId), { method: 'PATCH', body });
}

/** ITN-07: the backend renumbers and re-dates the other days. */
export function deleteDay(id: string, dayId: string): Promise<void> {
  return api<void>(dayPath(id, dayId), { method: 'DELETE' });
}

/** ITN-08: `position` is the new day number (1 is the first day). Answers the whole itinerary. */
export function moveDay(id: string, dayId: string, position: number): Promise<Itinerary> {
  return api<Itinerary>(`${itineraryPath(id)}/days/reorder`, { method: 'PATCH', body: { dayId, position } });
}

export type BudgetEntry = Itinerary['budgets'][number];
export type TransportCost = Itinerary['transportCosts'][number];
export type BudgetCategory = BudgetEntry['category'];
export type TransportMode = TransportCost['mode'];
export type SummaryCategory = BudgetSummary['totals'][number]['byCategory'][number]['category'];
export type NewBudgetBody = Required<BodyOf<'/api/itineraries/{id}/days/{dayId}/budgets', 'post'>>;
/** The day of a budget entry cannot be changed. */
export type BudgetChanges = BodyOf<'/api/budgets/{id}', 'patch'>;
export type TransportBody = BodyOf<'/api/itineraries/{id}/transport-costs', 'post'>;

const budgetPath = (entryId: string) => `/api/budgets/${encodeURIComponent(entryId)}`;
const transportPath = (entryId: string) => `/api/transport-costs/${encodeURIComponent(entryId)}`;

/** ITN-14. */
export function addBudget(id: string, dayId: string, body: NewBudgetBody): Promise<unknown> {
  return api(`${dayPath(id, dayId)}/budgets`, { method: 'POST', body });
}

export function updateBudget(entryId: string, body: BudgetChanges): Promise<unknown> {
  return api(budgetPath(entryId), { method: 'PATCH', body });
}

export function deleteBudget(entryId: string): Promise<void> {
  return api<void>(budgetPath(entryId), { method: 'DELETE' });
}

/** ITN-16. */
export function addTransportCost(id: string, body: TransportBody): Promise<unknown> {
  return api(`${itineraryPath(id)}/transport-costs`, { method: 'POST', body });
}

export function updateTransportCost(entryId: string, body: TransportBody): Promise<unknown> {
  return api(transportPath(entryId), { method: 'PATCH', body });
}

export function deleteTransportCost(entryId: string): Promise<void> {
  return api<void>(transportPath(entryId), { method: 'DELETE' });
}
