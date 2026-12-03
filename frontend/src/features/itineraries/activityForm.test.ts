import { describe, expect, it } from 'vitest';
import { activityDeletionMessage, activityFormSchema, centsToInput, toCreateBody, toUpdateBody } from './activityForm';

const values = { name: 'Pyramids', description: '', time: '', cost: '' };
const errorsOf = (input: object) => {
  const result = activityFormSchema.safeParse({ ...values, ...input });
  return result.success ? [] : result.error.issues.map((issue) => `${issue.path.join('.')}: ${issue.message}`);
};

describe('activity form (ITN-10)', () => {
  it('needs only a name', () => {
    expect(errorsOf({})).toEqual([]);
    expect(errorsOf({ name: '   ' })).toEqual(['name: Enter a name.']);
  });

  it('limits the name and the description like the backend does', () => {
    expect(errorsOf({ name: 'a'.repeat(101) })).toEqual(['name: Use at most 100 characters.']);
    expect(errorsOf({ description: 'a'.repeat(2001) })).toEqual(['description: Use at most 2000 characters.']);
  });

  it('accepts an HH:mm time and rejects anything else', () => {
    expect(errorsOf({ time: '23:59' })).toEqual([]);
    expect(errorsOf({ time: '24:00' })).toEqual(['time: Use a time like 08:30.']);
  });

  it.each(['-1', '1.234', 'ten', '1,50', '1000000000.01'])('rejects the cost "%s"', (cost) => {
    expect(errorsOf({ cost })).toHaveLength(1);
  });

  it('leaves out an empty time and cost when adding', () => {
    expect(toCreateBody(values)).toEqual({ name: 'Pyramids', description: '' });
  });

  it.each([
    ['0', 0],
    ['35', 3500],
    ['19.99', 1999],
    ['0.5', 50],
    [' 1.15 ', 115],
    ['1000000000', 100_000_000_000],
  ])('sends the cost "%s" as %i cents', (cost, cents) => {
    expect(toCreateBody({ ...values, time: '08:30', cost })).toEqual({ name: 'Pyramids', description: '', time: '08:30', costCents: cents });
  });

  it('clears the time and the cost with null when editing', () => {
    expect(toUpdateBody(values)).toEqual({ name: 'Pyramids', description: '', time: null, costCents: null });
  });

  it('turns stored cents back into what the cost box shows', () => {
    expect([centsToInput(null), centsToInput(0), centsToInput(3500), centsToInput(1999), centsToInput(5)]).toEqual(['', '0', '35', '19.99', '0.05']);
  });

  it('says what a delete removes, and that it is permanent', () => {
    expect(activityDeletionMessage({ images: [] })).toBe('This cannot be undone.');
    expect(activityDeletionMessage({ images: [{ id: '1', url: '/uploads/1.png' }] })).toBe('This also removes its photos (1). This cannot be undone.');
  });
});
