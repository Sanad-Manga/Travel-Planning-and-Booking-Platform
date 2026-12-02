/** "30" or "30.5" or "30.50" to 3000 / 3050 cents; null when it is not a price. */
export function priceToCents(text: string): number | null {
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(text.trim());
  if (!match) return null;
  return Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0') || '0');
}

export interface BaggageFormValues {
  price: string;
  maxExtraBags: string;
}

export type BaggageFormErrors = Partial<Record<keyof BaggageFormValues, string>>;

/** FLT-08: the price is typed in currency units (45 or 45.50) and sent as integer cents; 0 extra bags means none are offered. */
export function validateBaggage(values: BaggageFormValues): BaggageFormErrors {
  const errors: BaggageFormErrors = {};
  const cents = priceToCents(values.price);
  if (cents === null || cents < 1) errors.price = 'Enter the price of one extra bag above zero, like 30 or 30.50.';
  if (!/^\d+$/.test(values.maxExtraBags.trim())) errors.maxExtraBags = 'Enter a whole number, 0 or more.';
  return errors;
}
