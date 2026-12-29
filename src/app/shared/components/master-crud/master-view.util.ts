import type { MasterFieldConfig } from './master-crud.types';

/** A record's flag as a switch value: true / "Active" / "Yes" / "true" are on. */
function isOn(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  return typeof value === 'string' && /^(active|yes|true|1)$/i.test(value.trim());
}

function lookup(record: Record<string, unknown>): (key: string) => unknown {
  const keys = Object.keys(record);
  return key => {
    const match = keys.find(k => k.toLowerCase() === key.toLowerCase());
    return match === undefined ? undefined : record[match];
  };
}

const LINK_TYPES = /^(url|link)$/i;

/**
 * The record's stored attachment for a form field the record names differently. The form sends a file as
 * `attachment` and a link as `attachmentLink`; the record returns either one as `attachmentUrl`, with
 * `attachmentType` saying which ('pdf' / 'url' / 'link'). Without a type, an address ending in one of the field's
 * allowed extensions is a file, anything else a link.
 */
function storedAttachment(field: MasterFieldConfig, valueOf: (key: string) => unknown): string | undefined {
  if (field.type !== 'file' && field.type !== 'url') return undefined;
  const stem = field.key.replace(/(Link|Url|File)$/i, '');
  const url = valueOf(`${stem}Url`);
  if (typeof url !== 'string' || !url.trim()) return undefined;
  const type = valueOf(`${stem}Type`);
  const isLink = typeof type === 'string' && type.trim()
    ? LINK_TYPES.test(type.trim())
    : !(field.allowedExtensions ?? ['.pdf', '.jpg', '.jpeg', '.png']).some(ext =>
        url.split(/[?#]/)[0].toLowerCase().endsWith(ext.toLowerCase())
      );
  return (field.type === 'url') === isLink ? url.trim() : undefined;
}

/**
 * The files a record already has, by 'file' field key (their address): the Edit form shows them as the current
 * file. Choosing nothing keeps it.
 */
export function recordFileUrls(fields: MasterFieldConfig[], record: Record<string, unknown>): Record<string, string> {
  const valueOf = lookup(record);
  const urls: Record<string, string> = {};
  for (const f of fields) {
    if (f.type !== 'file') continue;
    const own = valueOf(f.key);
    const url = typeof own === 'string' && own.trim() ? own.trim() : storedAttachment(f, valueOf);
    if (url) urls[f.key] = url;
  }
  return urls;
}

/** "/api/media/news/seed/notice.pdf?token=..." -> "notice.pdf". */
export function fileNameOf(url: string): string {
  const path = url.split(/[?#]/)[0];
  const name = path.slice(path.lastIndexOf('/') + 1);
  try {
    return decodeURIComponent(name) || 'Current file';
  } catch {
    return name || 'Current file';
  }
}

/**
 * The starting values of an Edit form built from the backend's form fields: each field gets the record's value
 * (key matched case-insensitively; a link may come from the record's attachment address, see `storedAttachment`),
 * else its default. A file starts with no new file chosen (the current one is shown, see `recordFileUrls`).
 */
export function recordFormValues(
  fields: MasterFieldConfig[], defaults: Record<string, unknown>, record: Record<string, unknown>
): Record<string, unknown> {
  const valueOf = lookup(record);
  const values: Record<string, unknown> = {};
  for (const f of fields) {
    const own = valueOf(f.key);
    const raw = own === undefined || own === null || own === '' ? storedAttachment(f, valueOf) ?? own : own;
    const value = raw === undefined || raw === null ? defaults[f.key] : raw;
    if (f.type === 'file') values[f.key] = null;
    else if (f.type === 'boolean') values[f.key] = value === undefined ? false : isOn(value);
    else if (f.type === 'multiselect') {
      let multi = value;
      if ((multi === undefined || multi === null || (Array.isArray(multi) && multi.length === 0)) && f.key.endsWith('Ids')) {
        // The record sends the linked items as { id, name } lists: annexureIds <- annexures, schemeCategoryIds <- schemeCategories.
        const base = f.key.slice(0, -3);
        const alt = valueOf(`${base}s`) ?? (base.endsWith('y') ? valueOf(`${base.slice(0, -1)}ies`) : undefined) ?? valueOf(base);
        if (Array.isArray(alt)) multi = alt;
      }
      values[f.key] = Array.isArray(multi)
        ? multi.map(v => (typeof v === 'object' && v !== null && 'id' in v ? String((v as { id: unknown }).id) : String(v)))
        : typeof multi === 'string' && multi.trim() ? multi.split(',').map(s => s.trim()).filter(Boolean) : [];
    } else if (f.type === 'date') {
      // <input type="date"> takes yyyy-mm-dd; a date-time from the backend keeps its day.
      values[f.key] = value === undefined || value === null ? '' : String(value).slice(0, 10);
    } else values[f.key] = value === undefined || value === null ? '' : typeof value === 'number' && f.type === 'number' ? value : String(value);
  }
  return values;
}

/** "attachmentUrl" -> "Attachment Url", "created_at" -> "Created At". */
export function humanizeKey(key: string): string {
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim()
    .replace(/\b\w/g, c => c.toUpperCase());
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:?\d{2})?)?$/;

/** Keys that name an object, tried in this order before any other `...Name` field. */
const NAME_KEYS = ['schemeName', 'name', 'title', 'label', 'displayName'];

/**
 * A readable name for an object inside a record (an item of `tables`, `schemes`, ...): its `schemeName` / `name` /
 * `title` / `label`, else the first text field ending in "Name" (`tableName`, `processName`), else its `code`, else
 * its `id`. Empty when it has none of these, so it is never shown as "[object Object]".
 */
export function objectDisplayName(obj: Record<string, unknown>): string {
  const text = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');
  for (const key of NAME_KEYS) {
    const v = text(obj[key]);
    if (v) return v;
  }
  const nameKey = Object.keys(obj).find(k => /name$/i.test(k) && text(obj[k]));
  if (nameKey) return text(obj[nameKey]);
  return text(obj['code']) || text(obj['id']);
}

/** One item of a list value as text: objects by their name (see `objectDisplayName`), others as they are. */
function listItemText(item: unknown): string {
  if (item && typeof item === 'object' && !Array.isArray(item)) return objectDisplayName(item as Record<string, unknown>);
  return item === null || item === undefined ? '' : String(item).trim();
}

/** One value of a record as View shows it: '-' when empty, Yes / No, dates as "27 Nov 2026, 10:41 am". */
export function formatDetailValue(value: unknown): string {
  if (value === null || value === undefined || value === '') return '-';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (Array.isArray(value)) {
    const items = value.map(listItemText).filter(Boolean);
    return items.length ? items.join(', ') : '-';
  }
  if (typeof value === 'object') return objectDisplayName(value as Record<string, unknown>) || '-';
  if (typeof value === 'string' && ISO_DATE.test(value.trim())) {
    const raw = value.trim();
    const hasTime = raw.includes('T');
    // Backend UTC datetimes sometimes omit the trailing 'Z'; treat naive ISO timestamps as UTC so IST renders accurately.
    const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(raw);
    const normalized = hasTime && !hasZone ? `${raw}Z` : raw;
    const date = new Date(normalized);
    if (!Number.isNaN(date.getTime())) {
      return date.toLocaleString('en-GB', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        ...(hasTime ? { hour: '2-digit', minute: '2-digit', hour12: true } : {})
      });
    }
  }
  return String(value);
}

/** Shallow-clones form values (copying arrays) so edits can be compared against the opened record. */
export function snapshotFormValues(values: Record<string, unknown>): Record<string, unknown> {
  const copy: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(values)) {
    copy[k] = Array.isArray(v) ? [...v] : v;
  }
  return copy;
}

/** True when `current` differs from `initial` for the given field configuration. */
export function isMasterFieldEdited(field: MasterFieldConfig, current: unknown, initial: unknown): boolean {
  if (field.type === 'file') return typeof File !== 'undefined' && current instanceof File;
  if (field.type === 'boolean') return Boolean(current) !== Boolean(initial);
  if (Array.isArray(current) || Array.isArray(initial)) {
    const a = Array.isArray(current) ? current.map(String) : [];
    const b = Array.isArray(initial) ? initial.map(String) : [];
    return a.length !== b.length || a.some((v, i) => v !== b[i]);
  }
  const norm = (v: unknown) => (v === null || v === undefined ? '' : String(v));
  return norm(current) !== norm(initial);
}

const SCHEME_LIST_KEY = /^(schemes|applicableSchemes)$/i;

/** True when an object item in a detail array is an inactive or zero-access permission record. */
function isInactivePermissionEntry(item: unknown): boolean {
  if (!item || typeof item !== 'object' || Array.isArray(item)) return false;
  const obj = item as Record<string, unknown>;
  if ('isActive' in obj && obj['isActive'] === false) return true;
  if ('status' in obj && obj['status'] === false) return true;
  if ('canView' in obj && !obj['canView'] && !obj['canAdd'] && !obj['canEdit']) return true;
  return false;
}

/** Extracts bullet items for array fields or scheme-list strings in View Details; null when plain text applies. */
export function detailBulletList(key: string, value: unknown): string[] | null {
  if (!Array.isArray(value) && !SCHEME_LIST_KEY.test(key)) return null;
  const rawItems = Array.isArray(value)
    ? value.filter(v => !isInactivePermissionEntry(v)).map(listItemText)
    : typeof value === 'string'
      ? value.split(',').map(s => s.trim())
      : [];
  const items = rawItems.filter(Boolean);
  return items.length > 0 ? items : null;
}
