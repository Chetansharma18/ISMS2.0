import { formatDate } from '../../shared/utils/date.util';

/**
 * Holidays (backend `/api/holidays`, permission table Holidays): the rows the screen shows and the bodies it sends.
 * 26 January, 15 August and 2 October are always holidays (built in, no row); the list holds the other days.
 */
export interface HolidayItem {
  id: string;
  sNo: number;
  /** yyyy-mm-dd (what the date box takes and the backend sends). */
  date: string;
  /** dd/mm/yyyy for the table. */
  dateText: string;
  day: string;
  name: string;
  /** `Other` or `National`. */
  kind: string;
  kindLabel: string;
  status: 'Active' | 'Inactive';
  concurrencyStamp: string;
  updatedText: string;
  /** The row's own buttons (core/http/api-actions): edit = PUT, status = PATCH { isActive }. */
  actions: Record<string, { method: 'PUT' | 'PATCH'; url: string }>;
}

export const HOLIDAY_KIND_CHOICES = [
  { value: 'Other', label: 'Other (gazetted / state)' },
  { value: 'National', label: 'National' }
];

type Raw = Record<string, unknown>;
const rec = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {});
const text = (v: unknown): string => (typeof v === 'string' ? v.trim() : typeof v === 'number' ? String(v) : '');

/** One backend holiday as a table row. */
export function toHolidayItem(raw: unknown, index = 0): HolidayItem {
  const r = rec(raw);
  const root = rec(r['data']);
  const h = Object.keys(root).length && root['id'] !== undefined ? root : r;
  const id = text(h['id']);
  const date = text(h['date']).slice(0, 10);
  const kind = text(h['kind']) || 'Other';
  const updatedAt = text(h['updatedAt']) || text(h['createdAt']);
  const updatedBy = text(h['updatedBy']) || text(h['createdBy']);
  return {
    id,
    sNo: index + 1,
    date,
    dateText: date ? formatDate(`${date}T00:00:00`) : '-',
    day: text(h['day']),
    name: text(h['name']),
    kind,
    kindLabel: HOLIDAY_KIND_CHOICES.find(c => c.value === kind)?.label ?? kind,
    status: h['isActive'] === false ? 'Inactive' : 'Active',
    concurrencyStamp: text(h['concurrencyStamp']),
    updatedText: [updatedBy, updatedAt ? formatDate(updatedAt) : ''].filter(Boolean).join(' · ') || '-',
    actions: {
      edit: { method: 'PUT', url: `/api/holidays/${encodeURIComponent(id)}` },
      status: { method: 'PATCH', url: `/api/holidays/${encodeURIComponent(id)}/status` }
    }
  };
}

/** The Add / Edit form values as the request body (`concurrencyStamp` guards an edit against a stale row). */
export function toHolidayRequest(values: Record<string, unknown>, current: HolidayItem | null): Record<string, unknown> {
  return {
    date: text(values['date']).slice(0, 10),
    name: text(values['name']),
    kind: text(values['kind']) || 'Other',
    ...(current ? { concurrencyStamp: current.concurrencyStamp } : {})
  };
}

/** The list's query: page, size, the chosen filters and `filter=true` for the filter definitions. */
export function holidayListParams(page: number, pageSize: number, filters: Record<string, string>, includeFilters: boolean): Record<string, string | number | boolean> {
  return { page, pageSize, ...filters, ...(includeFilters ? { filter: true } : {}) };
}
