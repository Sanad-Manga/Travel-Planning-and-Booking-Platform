import type { BookingFilters } from '@/api/admin';

/** Match the backend's real YYYY-MM-DD calendar dates, including its supported years. */
export function isBookingDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

export function bookingDateErrors({ dateFrom, dateTo }: BookingFilters) {
  const errors: { dateFrom?: string; dateTo?: string } = {};
  if (dateFrom && !isBookingDate(dateFrom)) errors.dateFrom = 'Enter a real date in YYYY-MM-DD format.';
  if (dateTo && !isBookingDate(dateTo)) errors.dateTo = 'Enter a real date in YYYY-MM-DD format.';
  if (!errors.dateFrom && !errors.dateTo && dateFrom && dateTo && dateFrom > dateTo) {
    errors.dateTo = 'To date must be on or after From date.';
  }
  return errors;
}
