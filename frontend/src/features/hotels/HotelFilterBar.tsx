'use client';

import { useId, useState } from 'react';
import { TextField } from '@/components/TextField';
import {
  createFilterSchema,
  FILTER_FIELDS,
  firstErrorPerField,
  RATING_OPTIONS,
  SORT_OPTIONS,
  type HotelFilterValues,
  type HotelSearchFormValues,
  type SortChoice,
} from './hotelSearch';
import styles from './hotels.module.css';

export interface HotelFilterBarProps {
  /** The filters the current URL (the applied search) carries. */
  initial: HotelSearchFormValues;
  onApply: (filters: HotelFilterValues) => void;
  onSort: (sort: SortChoice) => void;
}

/**
 * HTL-12: narrow an existing result list by nightly price and average review rating, and reorder it.
 * Sorting is applied immediately; the price and rating edits wait for "Apply filters", so a partly
 * typed amount never sends a request. The parent gives a new `key` only when the URL's filters change,
 * which keeps unsaved edits while the sort changes.
 */
export function HotelFilterBar({ initial, onApply, onSort }: HotelFilterBarProps) {
  const [minPrice, setMinPrice] = useState(initial.minPrice);
  const [maxPrice, setMaxPrice] = useState(initial.maxPrice);
  const [minRating, setMinRating] = useState(initial.minRating);
  const [errors, setErrors] = useState<Partial<Record<keyof HotelFilterValues, string>>>({});
  const ratingId = useId();
  const ratingHintId = `${ratingId}-hint`;
  const ratingErrorId = `${ratingId}-error`;
  const sortId = useId();

  function apply() {
    const result = createFilterSchema().safeParse({ minPrice, maxPrice, minRating });
    if (!result.success) {
      setErrors(firstErrorPerField(result.error.issues, FILTER_FIELDS));
      return;
    }
    setErrors({});
    onApply(result.data);
  }

  return (
    <section className={`card ${styles.filterBar}`} aria-labelledby={`${sortId}-heading`}>
      <h2 id={`${sortId}-heading`} className={styles.filterTitle}>
        Filter and sort
      </h2>

      <div className={styles.filterGrid}>
        <TextField
          label="Minimum price per night"
          type="text"
          inputMode="decimal"
          placeholder="No minimum"
          hint="In the platform currency shown on each result."
          value={minPrice}
          onChange={(event) => {
            setMinPrice(event.target.value);
            setErrors((current) => ({ ...current, minPrice: undefined }));
          }}
          error={errors.minPrice}
        />
        <TextField
          label="Maximum price per night"
          type="text"
          inputMode="decimal"
          placeholder="No maximum"
          hint="Leave either price empty for no limit."
          value={maxPrice}
          onChange={(event) => {
            setMaxPrice(event.target.value);
            setErrors((current) => ({ ...current, maxPrice: undefined }));
          }}
          error={errors.maxPrice}
        />

        <div className="field">
          <label className="field-label" htmlFor={ratingId}>
            Minimum rating
          </label>
          <select
            id={ratingId}
            className="field-input"
            value={minRating}
            aria-invalid={errors.minRating ? true : undefined}
            aria-describedby={`${ratingHintId}${errors.minRating ? ` ${ratingErrorId}` : ''}`}
            onChange={(event) => {
              setMinRating(event.target.value);
              setErrors((current) => ({ ...current, minRating: undefined }));
            }}
          >
            <option value="">Any rating</option>
            {RATING_OPTIONS.map((rating) => (
              <option key={rating} value={rating}>
                {rating} {rating === '1' ? 'star' : 'stars'} or more
              </option>
            ))}
          </select>
          <p id={ratingHintId} className="field-hint">
            Hotels without reviews are hidden when you set a rating.
          </p>
          {errors.minRating ? (
            <p id={ratingErrorId} className="field-error">
              {errors.minRating}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label className="field-label" htmlFor={sortId}>
            Sort by
          </label>
          <select
            id={sortId}
            className="field-input"
            value={initial.sort}
            onChange={(event) => onSort(event.target.value as SortChoice)}
          >
            {SORT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className={styles.filterActions}>
        <button type="button" className="btn" onClick={apply}>
          Apply filters
        </button>
        <p className={styles.filterNote}>Sorting applies at once; price and rating wait for Apply filters.</p>
      </div>
    </section>
  );
}
