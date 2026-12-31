const IST_TIMEZONE = 'Asia/Kolkata';

function toDate(date: string | Date | null | undefined): Date | null {
  if (!date) return null;
  if (typeof date === 'string') {
    const trimmed = date.trim();
    const isoDay = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (isoDay) return new Date(Number(isoDay[1]), Number(isoDay[2]) - 1, Number(isoDay[3]));
    const dmy = /^(\d{2})[/-](\d{2})[/-](\d{4})$/.exec(trimmed);
    if (dmy) return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]));
    // A date-time without a zone (the backend sends UTC as "2026-03-05T08:30:00") is UTC, not local time.
    const hasTime = trimmed.includes('T');
    const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(trimmed);
    const d = new Date(hasTime && !hasZone ? `${trimmed}Z` : trimmed);
    return isNaN(d.getTime()) ? null : d;
  }
  return isNaN(date.getTime()) ? null : date;
}

/** dd/mm/yyyy (e.g. 05/03/2026). */
export function formatDate(date: string | Date | null | undefined, separator: string = '/'): string {
  if (!date) return '-';
  const d = toDate(date);
  if (!d) return String(date);

  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();

  return `${day}${separator}${month}${separator}${year}`;
}

/** dd/mm/yyyy (standardized portal format). */
export function formatDateMedium(date: string | Date | null | undefined, _separator: string = '/'): string {
  return formatDate(date, '/');
}

/** hh:mm AM/PM (12h, e.g. 02:07 PM). */
export function formatTime(date: string | Date | null | undefined): string {
  if (!date) return '-';
  const d = toDate(date);
  if (!d) return String(date);

  const h24 = d.getHours();
  const hours = String(h24 % 12 || 12).padStart(2, '0');
  const minutes = String(d.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes} ${h24 < 12 ? 'AM' : 'PM'}`;
}

/** dd/mm/yyyy, hh:mm AM/PM (e.g. 05/03/2026, 02:07 PM). */
export function formatDateTime(date: string | Date | null | undefined): string {
  if (!date) return '-';
  const d = toDate(date);
  if (!d) return String(date);
  return `${formatDate(d, '/')}, ${formatTime(d)}`;
}

/** Formats a date or timestamp in Asia/Kolkata timezone as dd/mm/yyyy (or dd/mm/yyyy, hh:mm AM/PM). */
export function formatDateIst(date: string | Date | null | undefined, withTime = false): string {
  if (!date) return '-';
  if (!withTime && typeof date === 'string') {
    const isoDay = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date.trim());
    if (isoDay) return `${isoDay[3]}/${isoDay[2]}/${isoDay[1]}`;
  }
  const d = toDate(date);
  if (!d) return String(date);
  try {
    const formatted = new Intl.DateTimeFormat('en-GB', {
      timeZone: IST_TIMEZONE,
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      ...(withTime ? { hour: '2-digit', minute: '2-digit', hour12: true } : {})
    }).format(d);
    return withTime ? formatted.replace(/\bam\b/i, 'AM').replace(/\bpm\b/i, 'PM') : formatted;
  } catch {
    return withTime ? formatDateTime(d) : formatDate(d, '/');
  }
}

export function isDateInPast(date: string | Date): boolean {
  const d = typeof date === 'string' ? new Date(date) : date;
  return d.getTime() < Date.now();
}

export function daysBetween(date1: string | Date, date2: string | Date): number {
  const d1 = typeof date1 === 'string' ? new Date(date1) : date1;
  const d2 = typeof date2 === 'string' ? new Date(date2) : date2;
  const diffTime = Math.abs(d2.getTime() - d1.getTime());
  return Math.ceil(diffTime / (1000 * 60 * 60 * 24));
}
