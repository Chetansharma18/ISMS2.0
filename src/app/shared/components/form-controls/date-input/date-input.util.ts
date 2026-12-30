/**
 * The rules of <app-date-input>: the field always shows dd/mm/yyyy (whatever the browser's language), while the value
 * it gives and takes stays the ISO day the backend uses (yyyy-mm-dd), like <input type="date"> did.
 */

const ISO_DAY = /^(\d{4})-(\d{2})-(\d{2})/;
const DISPLAY_DAY = /^(\d{2})\/(\d{2})\/(\d{4})$/;

/** A real calendar day (no 31/02, no month 13). */
function isRealDay(year: number, month: number, day: number): boolean {
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1) return false;
  return day <= new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/**
 * The ISO day of a value given to the field: 'yyyy-mm-dd', an ISO date-time (its day part), a Date (its local day),
 * or '' for anything else.
 */
export function toIsoDay(value: unknown): string {
  if (value instanceof Date) {
    if (isNaN(value.getTime())) return '';
    const m = String(value.getMonth() + 1).padStart(2, '0');
    const d = String(value.getDate()).padStart(2, '0');
    return `${value.getFullYear()}-${m}-${d}`;
  }
  if (typeof value !== 'string') return '';
  const m = ISO_DAY.exec(value.trim());
  if (!m) return '';
  return isRealDay(+m[1], +m[2], +m[3]) ? `${m[1]}-${m[2]}-${m[3]}` : '';
}

/** 'yyyy-mm-dd' -> 'dd/mm/yyyy' ('' when it is not a day). */
export function isoToDisplay(iso: string | null | undefined): string {
  const day = toIsoDay(iso);
  if (!day) return '';
  const [y, m, d] = day.split('-');
  return `${d}/${m}/${y}`;
}

/** 'dd/mm/yyyy' -> 'yyyy-mm-dd', or null when it is not a complete real day. */
export function displayToIso(text: string): string | null {
  const m = DISPLAY_DAY.exec(text.trim());
  if (!m) return null;
  return isRealDay(+m[3], +m[2], +m[1]) ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

/**
 * What the field shows while the user types: digits only, slashes put in after the day and the month
 * ("3012" -> "30/12", "30122026" -> "30/12/2026"). A pasted ISO day ("2026-12-30") becomes "30/12/2026".
 */
export function maskTyped(raw: string): string {
  const pastedIso = toIsoDay(raw);
  if (pastedIso && ISO_DAY.test(raw.trim())) return isoToDisplay(pastedIso);
  const digits = raw.replace(/\D/g, '').slice(0, 8);
  if (digits.length <= 2) return digits;
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`;
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`;
}

/** Why a typed value cannot be used, or null when it is fine (empty is fine: the field is cleared). */
export function dateProblem(text: string, min?: string | null, max?: string | null): string | null {
  if (!text.trim()) return null;
  const iso = displayToIso(text);
  if (!iso) return 'Enter the date as dd/mm/yyyy.';
  const lo = toIsoDay(min);
  const hi = toIsoDay(max);
  if (lo && iso < lo) return `Choose a date on or after ${isoToDisplay(lo)}.`;
  if (hi && iso > hi) return `Choose a date on or before ${isoToDisplay(hi)}.`;
  return null;
}
