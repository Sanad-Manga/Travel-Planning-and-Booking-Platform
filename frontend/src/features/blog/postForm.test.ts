import { describe, expect, it } from 'vitest';
import { normalizeTag, postFormSchema, tagProblem } from './postForm';

const valid = { title: 'Cairo', body: 'Text', tags: [] as string[] };
const messages = (values: object) => {
  const result = postFormSchema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe('post form rules (BLG-01, BLG-08)', () => {
  it('needs a title and a text, blank spaces do not count', () => {
    expect(messages({ ...valid, title: '   ', body: '' })).toEqual(['Enter a title.', 'Write the post text.']);
  });

  it('caps the title at 150 and the text at 10000 characters', () => {
    expect(messages({ ...valid, title: 'x'.repeat(150), body: 'y'.repeat(10000) })).toEqual([]);
    expect(messages({ ...valid, title: 'x'.repeat(151) })).toEqual(['Use at most 150 characters.']);
    expect(messages({ ...valid, body: 'y'.repeat(10001) })).toEqual(['Use at most 10000 characters.']);
  });

  it('allows up to 5 tags of up to 30 characters', () => {
    expect(messages({ ...valid, tags: ['a', 'b', 'c', 'd', 'e'] })).toEqual([]);
    expect(messages({ ...valid, tags: ['a', 'b', 'c', 'd', 'e', 'f'] })).toEqual(['Use at most 5 tags.']);
    expect(messages({ ...valid, tags: ['x'.repeat(31)] })).toEqual(['Each tag can have at most 30 characters.']);
  });

  it('stores tags trimmed and lower-case, like the backend', () => {
    expect(normalizeTag('  Road Trip ')).toBe('road trip');
  });

  it('explains why a tag cannot be added', () => {
    expect(tagProblem('Cairo', ['cairo'])).toBe('#cairo is already added.');
    expect(tagProblem('x'.repeat(31), [])).toBe('A tag can have at most 30 characters.');
    expect(tagProblem('f', ['a', 'b', 'c', 'd', 'e'])).toBe('You can add up to 5 tags.');
    expect(tagProblem('  ', [])).toBeNull();
    expect(tagProblem('nile', ['cairo'])).toBeNull();
  });
});
