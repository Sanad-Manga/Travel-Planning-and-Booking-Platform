import { describe, expect, it } from 'vitest';
import { formToNewReview, formToReviewUpdate, reviewFormSchema, reviewToForm } from './reviewFormRules';

const messages = (values: object) => {
  const result = reviewFormSchema.safeParse(values);
  return result.success ? [] : result.error.issues.map((issue) => issue.message);
};

describe('review form rules (HTL-23)', () => {
  it('needs a rating from 1 to 5; the written review is optional', () => {
    expect(messages({ rating: '4', comment: '' })).toEqual([]);
    expect(messages({ rating: '', comment: 'Nice' })).toEqual(['Choose a rating from 1 to 5 stars.']);
    expect(messages({ rating: '6', comment: '' })).toEqual(['Choose a rating from 1 to 5 stars.']);
  });

  it('allows at most 1000 characters of text', () => {
    expect(messages({ rating: '5', comment: 'x'.repeat(1000) })).toEqual([]);
    expect(messages({ rating: '5', comment: 'x'.repeat(1001) })).toEqual(['Use at most 1000 characters.']);
  });

  it('leaves a blank review out when creating, but sends it when editing so it can be cleared', () => {
    expect(formToNewReview({ rating: '4', comment: '   ' })).toEqual({ rating: 4 });
    expect(formToNewReview({ rating: '4', comment: ' Great view ' })).toEqual({ rating: 4, comment: 'Great view' });
    expect(formToReviewUpdate({ rating: '2', comment: '  ' })).toEqual({ rating: 2, comment: '' });
  });

  it('prefills the edit form from the saved review', () => {
    expect(reviewToForm({ id: 'v1', rating: 3, comment: 'Ok', createdAt: '2027-03-14T10:00:00.000Z' })).toEqual({ rating: '3', comment: 'Ok' });
  });
});
