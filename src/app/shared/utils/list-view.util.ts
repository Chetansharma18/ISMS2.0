import type { TableColumn } from '../components/table/table.types';
import { formatDateTime } from './date.util';

/**
 * Created At / Updated At on list screens: the two audit columns (hidden until the user ticks them in the
 * filter bar's "Columns" picker), the date range filter, and which optional columns a screen shows.
 */

/** The record date a date range filter looks at. */
export type AuditDateField = 'createdAt' | 'updatedAt';

/** A date range filter: inclusive local days as yyyy-mm-dd; an empty end is open. */
export interface DateRange {
  field: AuditDateField;
  from: string;
  to: string;
}

export const EMPTY_DATE_RANGE: DateRange = { field: 'createdAt', from: '', to: '' };

export const AUDIT_DATE_FIELDS: readonly { value: AuditDateField; label: string }[] = [
  { value: 'createdAt', label: 'Created' },
  { value: 'updatedAt', label: 'Updated' }
];

/** Keys of the audit date columns, in the order they are shown. */
export const AUDIT_COLUMN_KEYS: readonly AuditDateField[] = ['createdAt', 'updatedAt'];

/**
 * Who created / last changed a record ("Name (SSO ID)"). The backend adds them only for department staff
 * (ApiFieldPolicyFilter / AuditActorNames), so public users never get these columns.
 */
export type AuditActorField = 'createdByName' | 'updatedByName';
export const AUDIT_ACTOR_KEYS: readonly AuditActorField[] = ['createdByName', 'updatedByName'];

/** Every optional audit column: the dates and who made them. */
export type AuditField = AuditDateField | AuditActorField;
export const AUDIT_FIELD_KEYS: readonly AuditField[] = ['createdAt', 'createdByName', 'updatedAt', 'updatedByName'];

/**
 * A backend timestamp as a Date. The API sends UTC without a zone ("2026-12-17T08:21:00"), so a value without one
 * is read as UTC. Null when empty or not a date.
 */
export function auditDate(value: unknown): Date | null {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  if (typeof value !== 'string' || !value.trim()) return null;
  const v = value.trim();
  const dateOnly = /^\d{4}-\d{2}-\d{2}$/.test(v);
  const withZone = dateOnly || /([zZ]|[+-]\d{2}:?\d{2})$/.test(v) ? v : `${v}Z`;
  const time = Date.parse(withZone);
  return Number.isNaN(time) ? null : new Date(time);
}

/** "05 Mar 2026, 02:07 PM" in the user's time zone, or "-". */
export function auditDateText(value: unknown): string {
  const d = auditDate(value);
  return d ? formatDateTime(d) : '-';
}

const pick = (raw: Record<string, unknown>, keys: readonly string[]): string | null => {
  for (const key of keys) {
    const v = raw[key];
    if (typeof v === 'string' && v.trim()) return v.trim();
  }
  return null;
};

/** Created / last updated time of a backend record, whatever the API calls them. Missing ones are left out. */
export function auditDatesOf(raw: unknown): Partial<Record<AuditDateField, string>> {
  if (!raw || typeof raw !== 'object') return {};
  const r = raw as Record<string, unknown>;
  const createdAt = pick(r, ['createdAt', 'created_at', 'createdOn', 'CreatedAt']);
  const updatedAt = pick(r, ['updatedAt', 'updated_at', 'lastModifiedAt', 'modifiedAt', 'UpdatedAt']);
  return { ...(createdAt ? { createdAt } : {}), ...(updatedAt ? { updatedAt } : {}) };
}

/** Who created / last changed a backend record (the names the backend adds for department staff). */
export function auditActorsOf(raw: unknown): Partial<Record<AuditActorField, string>> {
  if (!raw || typeof raw !== 'object') return {};
  const r = raw as Record<string, unknown>;
  const createdByName = pick(r, ['createdByName']);
  const updatedByName = pick(r, ['updatedByName']);
  return { ...(createdByName ? { createdByName } : {}), ...(updatedByName ? { updatedByName } : {}) };
}

/** A row with the record's audit dates and who made them added when the row does not already carry them. */
export function withAuditDates<T>(row: T, raw: unknown): T {
  if (!row || typeof row !== 'object') return row;
  const dates = { ...auditDatesOf(raw), ...auditActorsOf(raw) };
  const r = row as Record<string, unknown>;
  const missing = Object.entries(dates).filter(([k]) => r[k] === undefined || r[k] === null || r[k] === '');
  return missing.length ? ({ ...row, ...Object.fromEntries(missing) } as T) : row;
}

/** The Created At / By and Updated At / By columns, hidden until the user shows them. */
export function auditColumns<T = any>(): TableColumn<T>[] {
  const byText = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : '-');
  return [
    { key: 'createdAt', label: 'Created At', width: 'min-w-[150px]', cellClass: 'tabular-nums whitespace-nowrap',
      hideable: true, defaultHidden: true, format: v => auditDateText(v) },
    { key: 'createdByName', label: 'Created By', width: 'min-w-[150px]', hideable: true, defaultHidden: true, format: byText },
    { key: 'updatedAt', label: 'Updated At', width: 'min-w-[150px]', cellClass: 'tabular-nums whitespace-nowrap',
      hideable: true, defaultHidden: true, format: v => auditDateText(v) },
    { key: 'updatedByName', label: 'Updated By', width: 'min-w-[150px]', hideable: true, defaultHidden: true, format: byText }
  ];
}

/** True when at least one row has a value for the audit column (a date, or a name for the "By" columns). */
export function rowsHaveAudit(rows: readonly unknown[], field: AuditField): boolean {
  if ((AUDIT_COLUMN_KEYS as readonly string[]).includes(field)) return rowsHaveDate(rows, field as AuditDateField);
  return rows.some(r => {
    const v = r && typeof r === 'object' ? (r as Record<string, unknown>)[field] : null;
    return typeof v === 'string' && !!v.trim();
  });
}

/** The columns with Created At / Updated At added before the Action column (kept when already there). */
export function withAuditColumns<T>(columns: readonly TableColumn<T>[]): TableColumn<T>[] {
  const missing = auditColumns<T>().filter(a => !columns.some(c => c.key === a.key));
  if (missing.length === 0) return [...columns];
  const actionAt = columns.findIndex(c => c.key === 'action' || c.type === 'action');
  const at = actionAt < 0 ? columns.length : actionAt;
  return [...columns.slice(0, at), ...missing, ...columns.slice(at)];
}

/** True when at least one row carries the date (so its column and the date filter make sense). */
export function rowsHaveDate(rows: readonly unknown[], field: AuditDateField): boolean {
  return rows.some(r => !!r && typeof r === 'object' && !!auditDate((r as Record<string, unknown>)[field]));
}

/** The columns without the audit columns (Created At / By, Updated At / By) that no row has a value for. */
export function withAvailableAuditColumns<T>(columns: readonly TableColumn<T>[], rows: readonly unknown[]): TableColumn<T>[] {
  return columns.filter(c => !(AUDIT_FIELD_KEYS as readonly string[]).includes(c.key) || !c.hideable || rowsHaveAudit(rows, c.key as AuditField));
}

/** Keys of the optional columns shown when the user has not chosen yet. */
export function defaultShownColumns(columns: readonly TableColumn[]): string[] {
  return columns.filter(c => c.hideable && !c.defaultHidden).map(c => c.key);
}

/** The columns to render: every fixed one, and the optional ones in `shown`. */
export function visibleColumns<T>(columns: readonly TableColumn<T>[], shown: readonly string[]): TableColumn<T>[] {
  return columns.filter(c => !c.hideable || shown.includes(c.key));
}

/** The user's local day of a date as yyyy-mm-dd. */
function localDay(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function isDateRangeActive(range: DateRange | null | undefined): boolean {
  return !!range && (!!range.from || !!range.to);
}

/**
 * Rows whose date falls in the range (both ends included, in the user's days). "Updated" of a record never
 * edited is its creation time. A row without the date is left out while a range is set.
 */
export function filterByDateRange<T>(rows: readonly T[], range: DateRange | null | undefined): T[] {
  if (!range || !isDateRangeActive(range)) return [...rows];
  const { from, to } = range.from && range.to && range.from > range.to ? { from: range.to, to: range.from } : range;
  return rows.filter(row => {
    const r = row as Record<string, unknown>;
    const value = range.field === 'updatedAt' ? r['updatedAt'] || r['createdAt'] : r['createdAt'];
    const d = auditDate(value);
    if (!d) return false;
    const day = localDay(d);
    return (!from || day >= from) && (!to || day <= to);
  });
}

/** Local midnight of a yyyy-mm-dd day, plus `addDays`, as a UTC ISO instant. Null for an invalid day. */
function dayStartIso(day: string, addDays = 0): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!m) return null;
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + addDays);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/**
 * The range as API query values (the backend's AuditDateQuery): createdFrom / createdTo or updatedFrom / updatedTo,
 * as instants of the user's days. "From" is the start of the first day (included); "To" the start of the day after
 * the last one (excluded). Empty ends are left out.
 */
export function dateRangeQuery(range: DateRange | null | undefined): Record<string, string> {
  if (!range || !isDateRangeActive(range)) return {};
  const swap = range.from && range.to && range.from > range.to;
  const from = swap ? range.to : range.from;
  const to = swap ? range.from : range.to;
  const prefix = range.field === 'updatedAt' ? 'updated' : 'created';
  const fromIso = from ? dayStartIso(from) : null;
  const toIso = to ? dayStartIso(to, 1) : null;
  return {
    ...(fromIso ? { [`${prefix}From`]: fromIso } : {}),
    ...(toIso ? { [`${prefix}To`]: toIso } : {})
  };
}
