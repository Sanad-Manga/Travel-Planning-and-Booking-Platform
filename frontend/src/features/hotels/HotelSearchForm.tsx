'use client';

import { useId, useState, type FormEvent } from 'react';
import { CityPicker, CountryPicker } from '@/components/pickers';
import { TextField } from '@/components/TextField';
import {
  addDaysUtc,
  createBaseSearchSchema,
  firstErrorPerField,
  isRealCalendarDate,
  todayUtc,
  type HotelDestinationMode,
  type HotelSearchBaseValues,
  type HotelSearchFormValues,
} from './hotelSearch';
import styles from './hotels.module.css';

export interface HotelSearchFormProps {
  /** The values the URL carries, so a shared link fills the form. */
  initial: HotelSearchFormValues;
  onSearch: (values: HotelSearchBaseValues) => void;
}

const BASE_FIELDS = ['mode', 'cityId', 'countryCode', 'checkIn', 'checkOut', 'guests', 'rooms'] as const;

function baseOf(values: HotelSearchFormValues): HotelSearchBaseValues {
  const { mode, cityId, countryCode, checkIn, checkOut, guests, rooms } = values;
  return { mode, cityId, countryCode, checkIn, checkOut, guests, rooms };
}

/**
 * HTL-11: the top of the hotel search. Destination (city OR country), dates, guests and rooms.
 * The parent gives the component a new `key` when the URL changes, so this state always starts from
 * the link or the last submitted search, while typing is never interrupted.
 */
export function HotelSearchForm({ initial, onSearch }: HotelSearchFormProps) {
  const [values, setValues] = useState<HotelSearchBaseValues>(() => baseOf(initial));
  const [errors, setErrors] = useState<Partial<Record<keyof HotelSearchBaseValues, string>>>({});
  const today = todayUtc();
  const modeName = useId();

  function set(field: keyof HotelSearchBaseValues) {
    return (value: string) => {
      setValues((current) => ({ ...current, [field]: value }));
      setErrors((current) => ({ ...current, [field]: undefined }));
    };
  }

  function changeMode(mode: HotelDestinationMode) {
    setValues((current) => ({
      ...current,
      mode,
      cityId: mode === 'city' ? current.cityId : '',
      countryCode: mode === 'country' ? current.countryCode : '',
    }));
    setErrors((current) => ({ ...current, cityId: undefined, countryCode: undefined }));
  }

  function changeCheckIn(checkIn: string) {
    setValues((current) => ({
      ...current,
      checkIn,
      // Keep a real stay: moving check-in past check-out moves check-out to the next day.
      checkOut:
        isRealCalendarDate(checkIn) && current.checkOut && current.checkOut <= checkIn
          ? addDaysUtc(checkIn, 1)
          : current.checkOut,
    }));
    setErrors((current) => ({ ...current, checkIn: undefined, checkOut: undefined }));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const result = createBaseSearchSchema(today).safeParse(values);
    if (!result.success) {
      setErrors(firstErrorPerField(result.error.issues, BASE_FIELDS));
      return;
    }
    setErrors({});
    onSearch(result.data);
  }

  const earliestCheckOut = isRealCalendarDate(values.checkIn) ? addDaysUtc(values.checkIn, 1) : addDaysUtc(today, 1);

  return (
    <form className={styles.searchForm} onSubmit={submit} noValidate>
      <fieldset className={styles.modeGroup}>
        <legend className="field-label">Search by</legend>
        <div className={styles.modeOptions}>
          <label className={styles.modeOption}>
            <input
              type="radio"
              name={modeName}
              value="city"
              checked={values.mode === 'city'}
              onChange={() => changeMode('city')}
            />
            City
          </label>
          <label className={styles.modeOption}>
            <input
              type="radio"
              name={modeName}
              value="country"
              checked={values.mode === 'country'}
              onChange={() => changeMode('country')}
            />
            Country
          </label>
        </div>
      </fieldset>

      <div className={styles.destination}>
        {values.mode === 'city' ? (
          <CityPicker
            label="City"
            required
            value={values.cityId}
            onChange={set('cityId')}
            error={errors.cityId}
          />
        ) : (
          <CountryPicker
            label="Country"
            required
            value={values.countryCode}
            onChange={set('countryCode')}
            error={errors.countryCode}
          />
        )}
      </div>

      <div className={styles.pair}>
        <TextField
          label="Check-in"
          type="date"
          required
          min={today}
          value={values.checkIn}
          onChange={(event) => changeCheckIn(event.target.value)}
          error={errors.checkIn}
        />
        <TextField
          label="Check-out"
          type="date"
          required
          min={earliestCheckOut}
          value={values.checkOut}
          onChange={(event) => set('checkOut')(event.target.value)}
          error={errors.checkOut}
        />
      </div>

      <div className={styles.pair}>
        <TextField
          label="Guests"
          type="number"
          inputMode="numeric"
          min={1}
          max={100}
          step={1}
          required
          hint="Everyone staying, including children."
          value={values.guests}
          onChange={(event) => set('guests')(event.target.value)}
          error={errors.guests}
        />
        <TextField
          label="Rooms"
          type="number"
          inputMode="numeric"
          min={1}
          max={10}
          step={1}
          required
          hint="Between 1 and 10."
          value={values.rooms}
          onChange={(event) => set('rooms')(event.target.value)}
          error={errors.rooms}
        />
      </div>

      <div className={styles.searchActions}>
        <button type="submit" className="btn btn-primary">
          Search hotels
        </button>
        <p className={styles.searchNote}>Prices are the cheapest total for the whole stay.</p>
      </div>
    </form>
  );
}
