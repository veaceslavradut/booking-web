import { config } from '../config';

const priceFormatters = new Map<string, Intl.NumberFormat>();

/** "30.00" → "€30.00" (locale-aware). Prices arrive as decimal strings, never floats. */
export function formatPrice(amount: string, currency: string = config.currency): string {
  let formatter = priceFormatters.get(currency);
  if (!formatter) {
    formatter = new Intl.NumberFormat('en', { style: 'currency', currency });
    priceFormatters.set(currency, formatter);
  }
  return formatter.format(Number(amount));
}

/** 45 → "45 min", 60 → "1 h", 90 → "1 h 30 min". */
export function formatDuration(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} min`;
  return rest === 0 ? `${hours} h` : `${hours} h ${rest} min`;
}
