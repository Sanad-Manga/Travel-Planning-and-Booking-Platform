export const CABIN_CLASSES = ['ECONOMY', 'PREMIUM_ECONOMY', 'BUSINESS', 'FIRST'] as const;
export type CabinClassName = (typeof CABIN_CLASSES)[number];

export const CABIN_LABELS: Record<CabinClassName, string> = {
  ECONOMY: 'Economy',
  PREMIUM_ECONOMY: 'Premium economy',
  BUSINESS: 'Business',
  FIRST: 'First',
};

/** What the cabin form holds: text as typed. The price is in whole currency units; the API wants integer cents. */
export interface CabinFormValues {
  cabinClass: string;
  totalSeats: string;
  price: string;
  freeBags: string;
  maxBagWeightKg: string;
}

export type CabinFormErrors = Partial<Record<keyof CabinFormValues, string>>;

export const EMPTY_CABIN: CabinFormValues = { cabinClass: '', totalSeats: '', price: '', freeBags: '1', maxBagWeightKg: '23' };

const isWhole = (text: string) => /^\d+$/.test(text.trim());

/** "450" or "450.5" or "450.50" to 45000 / 45050 cents; null when it is not a price. */
export function priceToCents(text: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0') || '0');
}

export function centsToPrice(cents: number): string {
  return (cents / 100).toFixed(2);
}

/** FLT-04: catches empty or impossible input; the backend still checks the seat rules against bookings. */
export function validateCabin(values: CabinFormValues, options: { classRequired: boolean }): CabinFormErrors {
  const errors: CabinFormErrors = {};
  if (options.classRequired && !values.cabinClass) errors.cabinClass = 'Choose the cabin class.';
  if (!isWhole(values.totalSeats) || Number(values.totalSeats) < 1) errors.totalSeats = 'Enter a whole number of seats, at least 1.';
  const cents = priceToCents(values.price);
  if (cents === null || cents < 1) errors.price = 'Enter a price above zero, like 450 or 450.50.';
  if (!isWhole(values.freeBags)) errors.freeBags = 'Enter a whole number of free bags, 0 or more.';
  if (!isWhole(values.maxBagWeightKg) || Number(values.maxBagWeightKg) < 1) errors.maxBagWeightKg = 'Enter the maximum weight per bag in kg, at least 1.';
  return errors;
}
