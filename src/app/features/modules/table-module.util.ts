import type { TableColumn } from '../../shared/components/table/table.types';
import { humanizeTableName } from '../../core/permissions/permitted-tables.util';
import { formatDateTime } from '../../shared/utils/date.util';
import { ApiActions, listActionsOf, recordActionsOf } from '../../core/http/api-actions';
import type { MasterFilterConfig } from '../../shared/components/master-crud/master-crud.types';

/*
 * Helpers for the generic page of a permitted table without a dedicated screen. The page reads the table's
 * `apiEndpoint` (from GET /auth/permissions) and shows whatever list or record it returns, read-only.
 */

export type ModuleRow = Record<string, unknown>;

export interface ModuleData {
  /** The records, when the endpoint returned a list. */
  rows: ModuleRow[] | null;
  /** The fields of a single object, when it returned no list (e.g. a diagnostics summary). */
  record: ModuleRow | null;
  /** The list's own actions (e.g. `create`), when the response sent them next to the records. */
  listActions?: ApiActions | null;
  /** Paging of the response (`page`, `pageSize`, `totalCount`), when the backend pages the list. */
  paging?: ModulePaging | null;
  /** The filters the backend offers (`availableFilters`, sent when asked with `filter=true`). */
  filters?: MasterFilterConfig[] | null;
}

export interface ModulePaging {
  page: number;
  pageSize: number;
  totalCount: number;
}

/** The envelope that holds the list: the response itself, or its `data` object. */
function envelopeOf(response: unknown): Raw | null {
  if (!isObject(response)) return null;
  return isObject(response['data']) && !Array.isArray(response['items']) ? response['data'] : response;
}

const num = (value: unknown): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/** Paging of a list response, or null when it is not a paged list. */
export function toModulePaging(response: unknown): ModulePaging | null {
  const env = envelopeOf(response);
  if (!env) return null;
  const page = num(env['page']);
  const pageSize = num(env['pageSize']);
  const totalCount = num(env['totalCount']) ?? num(env['total']);
  return page !== null && pageSize !== null && totalCount !== null ? { page, pageSize, totalCount } : null;
}

/**
 * The backend's filter definitions as filter-bar filters, whatever shape each takes:
 * `{ key, label, type: 'text' | 'boolean' | 'select' | 'date', options: string[] | { label, value }[] }`.
 * Option values are kept as text (sent back as query values: `status=true`). Null when the response has none.
 */
export function toModuleFilters(response: unknown): MasterFilterConfig[] | null {
  const env = envelopeOf(response);
  const raw = env?.['availableFilters'] ?? env?.['filters'];
  if (!Array.isArray(raw)) return null;
  const filters: MasterFilterConfig[] = [];
  for (const def of raw) {
    if (!isObject(def) || typeof def['key'] !== 'string' || !def['key'].trim()) continue;
    const key = def['key'].trim();
    const label = typeof def['label'] === 'string' && def['label'].trim() ? def['label'].trim() : fieldLabel(key);
    const type = String(def['type'] ?? '').toLowerCase();
    const options = Array.isArray(def['options']) ? def['options'] : [];
    let choices = options
      .map(opt => (isObject(opt)
        ? { value: String(opt['value'] ?? opt['label'] ?? ''), label: String(opt['label'] ?? opt['value'] ?? '') }
        : { value: String(opt), label: String(opt) }))
      .filter(c => c.value !== '');
    if (type === 'boolean' && choices.length === 0) choices = [{ value: 'true', label: 'Yes' }, { value: 'false', label: 'No' }];
    if (type === 'date') filters.push({ key, label, type: 'date' });
    else if (choices.length > 0) filters.push({ key, label, type: 'select', choices });
    else filters.push({ key, label, type: 'text', placeholder: `Search ${label.toLowerCase()}...` });
  }
  return filters;
}

type Raw = Record<string, unknown>;
const isObject = (value: unknown): value is Raw => !!value && typeof value === 'object' && !Array.isArray(value);

/** Envelope keys that hold the list, in the order they are tried (`{ data: { items } }` included). */
const LIST_KEYS = ['data', 'items', 'records', 'results', 'rows', 'value', 'list'];
/** Envelope fields that describe the response, not the record. */
const ENVELOPE_KEYS = new Set(['success', 'message', 'statusCode', 'errors', 'traceId']);
/** Fields never shown on a generic page (sensitive secrets/tokens; byOTP/totp are 2FA method flags, not secrets). */
const HIDDEN_FIELD = /password|secret|hash|salt|apikey/i;

function findList(value: unknown, depth = 0): unknown[] | null {
  if (Array.isArray(value)) return value;
  if (!isObject(value) || depth > 2) return null;
  for (const key of LIST_KEYS) {
    const found = Object.keys(value).find(k => k.toLowerCase() === key);
    if (found === undefined) continue;
    const list = findList(value[found], depth + 1);
    if (list) return list;
  }
  return null;
}

/** The list (or the single record) in an API response, whatever envelope it uses. */
export function toModuleData(response: unknown): ModuleData {
  const list = findList(response);
  if (list) {
    return {
      rows: list.filter(isObject),
      record: null,
      listActions: listActionsOf(response),
      paging: toModulePaging(response),
      filters: toModuleFilters(response)
    };
  }
  const body = isObject(response) && isObject(response['data']) ? response['data'] : response;
  if (!isObject(body)) return { rows: [], record: null };
  const record: ModuleRow = {};
  for (const [key, value] of Object.entries(body)) {
    if (!ENVELOPE_KEYS.has(key) && !HIDDEN_FIELD.test(key)) record[key] = value;
  }
  return { rows: null, record };
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}(T[\d:.]+(Z|[+-]\d{2}:?\d{2})?)?$/;

/** A cell value as text: Yes / No for flags, readable dates, lists joined, steps summarized, plain objects left out. */
export function moduleCellText(value: unknown): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (typeof value === 'string' && ISO_DATE.test(value) && value.includes('T')) return formatDateTime(value);
  if (Array.isArray(value)) {
    if (value.length === 0) return '0 items';
    if (value.every(v => !isObject(v))) return value.map(String).join(', ');
    // Arrays of objects (such as form steps): summarize cleanly instead of hiding or rendering blank
    const titles = value
      .map(item => {
        if (!isObject(item)) return String(item);
        const title = item['stepTitle'] ?? item['title'] ?? item['name'] ?? item['label'] ?? item['stepKey'] ?? item['key'];
        return title ? String(title) : null;
      })
      .filter((t): t is string => !!t);
    if (titles.length > 0) return `${value.length} step(s): ${titles.join(', ')}`;
    return `${value.length} items`;
  }
  if (isObject(value)) return '';
  return String(value);
}

/**
 * Columns from the records: every field that holds plain values (text, number, flag, date, list of values) in the
 * first records, in the backend's order with `id` first, at most `max`. Secrets and nested objects are left out.
 */
export function moduleColumns(rows: readonly ModuleRow[], max = 8): TableColumn<ModuleRow>[] {
  const keys: string[] = [];
  const nested = new Set<string>();
  for (const row of rows.slice(0, 25)) {
    for (const [key, value] of Object.entries(row)) {
      if (isObject(value) || (Array.isArray(value) && value.some(isObject))) nested.add(key);
      if (!keys.includes(key)) keys.push(key);
    }
  }
  const shown = keys.filter(k => !nested.has(k) && !HIDDEN_FIELD.test(k));
  const id = shown.findIndex(k => k.toLowerCase() === 'id');
  if (id > 0) shown.unshift(...shown.splice(id, 1));
  return shown.slice(0, max).map(key => ({
    key,
    label: fieldLabel(key),
    format: (value: unknown) => moduleCellText(value)
  }));
}

/** "createdAt" -> "Created At", "id" -> "ID". */
export function fieldLabel(key: string): string {
  return key.toLowerCase() === 'id' ? 'ID' : humanizeTableName(key);
}

// ---------------------------------------------------------------- the masters' table for a generic module

/** A record as the master table shows it: `id`, `sNo`, `status` and the backend record in `_raw`. */
export interface ModuleItem extends ModuleRow {
  id: string;
  sNo: number;
  status?: string;
  _raw: ModuleRow;
}

export type ModuleFieldKind = 'text' | 'textarea' | 'number' | 'flag';

/** A field of the add / edit form, guessed from the records the endpoint returned. */
export interface ModuleField {
  key: string;
  label: string;
  kind: ModuleFieldKind;
}

/** What the endpoint's records allow: the id field, the Active flag and the editable fields. */
export interface ModuleShape {
  idKey: string;
  /** `isActive` (or a boolean `status`) when the records have one: drives the Active switch. */
  activeKey: string | null;
  fields: ModuleField[];
  columns: TableColumn<ModuleItem>[];
}

/** Fields the backend fills in itself, never typed in the form. */
<<<<<<< Updated upstream
const SYSTEM_FIELD = /^(id|createdAt|created_at|createdBy|created_by|createdOn|updatedAt|updated_at|updatedBy|modifiedAt|modifiedBy|lastModifiedBy|last_modified_by|deletedAt|deletedBy|isDeleted|rowVersion|concurrencyStamp)$/i;
=======
const SYSTEM_FIELD = /^(id|createdAt|createdBy|createdOn|updatedAt|updatedBy|updatedOn|modifiedAt|modifiedBy|deletedAt|deletedBy|isDeleted|rowVersion|concurrencyStamp|attachmentType)$/i;
>>>>>>> Stashed changes
const LONG_TEXT_KEY = /description|content|remarks?|body|message|details|address|notes?/i;
const FLAG_OPTIONS = ['Yes', 'No'];

function idKeyOf(rows: readonly ModuleRow[]): string | null {
  const keys = Object.keys(rows[0] ?? {});
  const unique = (key: string) => {
    const values = rows.map(r => r[key]);
    return values.every(v => v !== null && v !== undefined && v !== '') && new Set(values.map(String)).size === values.length;
  };
  const exact = keys.find(k => k.toLowerCase() === 'id');
  if (exact && unique(exact)) return exact;
  return keys.find(k => /id$/i.test(k) && unique(k)) ?? null;
}

function activeKeyOf(rows: readonly ModuleRow[]): string | null {
  const keys = Object.keys(rows[0] ?? {});
  return keys.find(k => /^(isActive|active|status)$/i.test(k) && rows.every(r => typeof r[k] === 'boolean' || r[k] == null)) ?? null;
}

/**
 * The table and form of a generic module, from its records. Null when the records have no usable id (rows cannot
 * be edited or deleted then) or there are no records to learn the fields from.
 */
export function moduleShape(rows: readonly ModuleRow[], maxColumns = 6): ModuleShape | null {
  if (rows.length === 0) return null;
  const idKey = idKeyOf(rows);
  if (!idKey) return null;
  const activeKey = activeKeyOf(rows);
  const sample = rows.slice(0, 25);
  const kinds = new Map<string, ModuleFieldKind>();
  for (const row of sample) {
    for (const [key, value] of Object.entries(row)) {
      if (key === idKey || key === activeKey || key.startsWith('_') || SYSTEM_FIELD.test(key) || HIDDEN_FIELD.test(key)) continue;
      if (isObject(value) || Array.isArray(value)) continue;
      if (value === null || value === undefined) {
        if (!kinds.has(key)) kinds.set(key, LONG_TEXT_KEY.test(key) ? 'textarea' : 'text');
        continue;
      }
      const kind: ModuleFieldKind = typeof value === 'boolean' ? 'flag'
        : typeof value === 'number' ? 'number'
        : LONG_TEXT_KEY.test(key) || String(value).length > 120 ? 'textarea' : 'text';
      const known = kinds.get(key);
      if (!known || known === 'text') kinds.set(key, kind);
    }
  }
  // A field holding a nested object or list in any record is not editable here.
  for (const row of sample) for (const [key, value] of Object.entries(row)) if (isObject(value) || Array.isArray(value)) kinds.delete(key);

  const fields = [...kinds.entries()].map(([key, kind]) => ({ key, label: fieldLabel(key), kind }));
  const colKey = (key: string) => (key.toLowerCase() === 'action' ? 'actionLabel' : key);
  const columns: TableColumn<ModuleItem>[] = [
    { key: 'sNo', label: 'S. No.', align: 'center', width: 'w-16 min-w-[65px]' },
    ...fields
      .slice(0, maxColumns)
<<<<<<< Updated upstream
      .map(f => ({ key: colKey(f.key), label: f.label, format: (v: unknown) => moduleCellText(v) || '-' })),
=======
      .map(f =>
        isAttachmentKey(f.key)
          ? { key: f.key, label: 'Attachment', type: 'custom' as const, align: 'center' as const, width: 'w-32 min-w-[120px]' }
          : { key: f.key, label: f.label, format: (v: unknown) => moduleCellText(v) || '-' }
      ),
>>>>>>> Stashed changes
    ...(activeKey ? [{ key: 'status', label: 'Status', type: 'custom' as const, align: 'center' as const }] : [])
  ];
  if (columns.length === (activeKey ? 2 : 1) && fields[0]) {
    // Only long texts: show the first of them.
    columns.splice(1, 0, { key: fields[0].key, label: fields[0].label, format: (v: unknown) => moduleCellText(v) || '-' });
  }
  return { idKey, activeKey, fields, columns };
}

/**
 * One backend record as a master table row (flags shown as Yes / No, the Active flag as status). Its buttons
 * (`actions`) are its own or, when the list sends templates (`/api/news/{id}`), those filled in for it.
 */
export function toModuleItem(raw: unknown, index: number, shape: ModuleShape, listActions?: ApiActions | null): ModuleItem {
  const row = isObject(raw) ? raw : {};
  const item: ModuleItem = { ...row, id: String(row[shape.idKey] ?? ''), sNo: index + 1, _raw: row };
  const actions = recordActionsOf(row, listActions);
  if (actions) item['actions'] = actions;
  if ('action' in row && !('actionLabel' in row)) item['actionLabel'] = row['action'];
  for (const f of shape.fields) if (f.kind === 'flag' && typeof row[f.key] === 'boolean') item[f.key] = row[f.key] ? 'Yes' : 'No';
  if (shape.activeKey) item.status = row[shape.activeKey] === false ? 'Inactive' : 'Active';
  return item;
}

/** Blank form values for "Add". */
export function moduleDefaults(shape: ModuleShape): Record<string, unknown> {
  return Object.fromEntries(shape.fields.map(f => [f.key, f.kind === 'flag' ? 'No' : '']));
}

/**
 * The request body: the record as the backend sent it (PUT replaces it), with the form values typed back (Yes / No
 * to true / false, numbers to numbers, empty to null) and the Active switch as the record's own flag.
 */
export function toModuleBody(shape: ModuleShape, values: Record<string, unknown>, current: ModuleItem | null): ModuleRow {
  const body: ModuleRow = { ...(current?._raw ?? {}) };
  // The row's buttons (`actions`, see core/http/api-actions) describe the record; they are not part of it.
  delete body['actions'];
  for (const f of shape.fields) {
    if (!(f.key in values)) continue;
    const v = values[f.key];
    const text = typeof v === 'string' ? v.trim() : v;
    if (f.kind === 'flag') body[f.key] = text === 'Yes' || text === true;
    else if (f.kind === 'number') body[f.key] = text === '' || text === null || text === undefined ? null : Number(text);
    else body[f.key] = text === '' ? null : text;
  }
  if (shape.activeKey) {
    const status = values['status'];
    body[shape.activeKey] = status !== undefined ? status !== 'Inactive' : current ? current.status !== 'Inactive' : true;
  }
  return body;
}

/** "News" -> "News", "PaymentRefunds" -> "Payment Refund" (the entity name in "Add ..." / "Edit ..."). */
export function entityName(label: string): string {
  if (/(ss|us|is|ews)$/i.test(label)) return label;
  if (/ies$/i.test(label)) return label.replace(/ies$/i, 'y');
  return label.replace(/s$/i, '');
}

<<<<<<< Updated upstream
/** The fields of a single record as label / value pairs. */
=======
// ---------------------------------------------------------------- attachments (News: a PDF or a link)

/** Fields that hold an attachment address: `attachmentUrl`, `documentPath`, `fileUrl`, ... */
const ATTACHMENT_KEY = /^(attachment|document|file|pdf)\w*(url|path|link)$|^attachment$/i;

export function isAttachmentKey(key: string): boolean {
  return ATTACHMENT_KEY.test(key);
}

/** A record's attachment: a stored PDF (fetched through the API with its headers) or an external link. */
export interface ModuleAttachment {
  kind: 'pdf' | 'url';
  /** `pdf`: API path without the `/api` prefix (`/media/news/x.pdf?token=t`); `url`: the full external address. */
  href: string;
}

/**
 * The attachment in `value`. The backend's `attachmentType` ("pdf" / "url") decides when the record has one;
 * otherwise an absolute http(s) address outside `/api/` is a link and anything else a stored file.
 */
export function moduleAttachment(value: unknown, type?: unknown): ModuleAttachment | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  const v = value.trim();
  const absolute = /^https?:\/\//i.test(v);
  const declared = typeof type === 'string' ? type.toLowerCase() : '';
  const kind: 'pdf' | 'url' = declared === 'url' || declared === 'pdf' ? declared : absolute && !/\/api\/media\//i.test(v) ? 'url' : 'pdf';
  if (kind === 'url') return absolute ? { kind, href: v } : null;
  if (absolute) return null; // A stored file is always served by our own API, never from another host.
  const path = `/${v.replace(/^\/+/, '')}`.replace(/^\/api(?=\/)/i, '');
  return { kind, href: path };
}

/** The fields of a single record as label / value pairs (plain values only). */
>>>>>>> Stashed changes
export function moduleRecordFields(record: ModuleRow): { label: string; value: string }[] {
  return Object.entries(record)
    .filter(([key, value]) => !HIDDEN_FIELD.test(key) && !(isObject(value) && Object.keys(value).length === 0))
    .map(([key, value]) => ({ label: fieldLabel(key), value: moduleCellText(value) }));
}
