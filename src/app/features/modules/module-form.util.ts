import { ApiAction, parseApiAction } from '../../core/http/api-actions';
import type { MasterFieldConfig, MasterFieldType } from '../../shared/components/master-crud/master-crud.types';

/**
 * The Add form a table's backend describes at GET `<endpoint>/form` (e.g. /api/news/form):
 *
 *   { title, submitAction: { method, url, contentType }, readOnlyFields: [...],
 *     fields: [{ key, label, type, required, readOnly, minLength, maxLength, placeholder, defaultValue,
 *                allowedExtensions, maxFileSizeMb, options }] }
 */
export interface ModuleFormSchema {
  title?: string;
  fields: MasterFieldConfig[];
  defaults: Record<string, unknown>;
  submitAction: ApiAction | null;
  /** The backend reads the form as multipart/form-data (needed for files). */
  multipart: boolean;
  /** Field keys whose backend option values are numeric so JSON submits preserve number types. */
  numericKeys?: string[];
  /** Edit form: the record's current values (`values`). */
  values?: Record<string, unknown>;
}

export interface ModuleFormOptions {
  /**
   * Edit form: read-only fields are kept and shown disabled (e.g. the role name) instead of being left out.
   * They are never sent either way.
   */
  keepReadOnly?: boolean;
}

const FIELD_TYPES: Record<string, MasterFieldType> = {
  text: 'text',
  string: 'text',
  email: 'text',
  textarea: 'textarea',
  number: 'number',
  integer: 'number',
  boolean: 'boolean',
  checkbox: 'boolean',
  switch: 'boolean',
  url: 'url',
  date: 'date',
  file: 'file',
  select: 'select',
  multiselect: 'multiselect'
};

const str = (v: unknown): string | undefined => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
const num = (v: unknown): number | undefined => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);

function humanize(key: string): string {
  const words = key.replace(/([a-z0-9])([A-Z])/g, '$1 $2').replace(/[_-]+/g, ' ').trim();
  return words.charAt(0).toUpperCase() + words.slice(1);
}

interface ParsedFieldOptions {
  options?: string[];
  choices?: { value: string; label: string; prefix?: string }[];
  numeric: boolean;
}

const NUMERIC_RE = /^-?\d+(\.\d+)?$/;

function parseFieldOptions(raw: unknown): ParsedFieldOptions {
  if (!Array.isArray(raw)) return { numeric: false };
  const options: string[] = [];
  const choices: { value: string; label: string; prefix?: string }[] = [];
  let hasDistinctLabel = false;
  let numeric = false;

  for (const item of raw) {
    if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      const rawVal = obj['value'] ?? obj['id'];
      const rawLbl = obj['label'] ?? obj['name'] ?? obj['category'];
      if (typeof rawVal === 'number' && Number.isFinite(rawVal)) numeric = true;
      const value = rawVal !== null && rawVal !== undefined ? String(rawVal).trim() : '';
      const text = rawLbl !== null && rawLbl !== undefined ? String(rawLbl).trim() : '';
      if (!value && !text) continue;
      const finalValue = value || text;
      options.push(finalValue);
      if (text && value && text !== value) {
        hasDistinctLabel = true;
        choices.push({ value: finalValue, label: text, prefix: value });
      } else {
        choices.push({ value: finalValue, label: text || value });
      }
    } else if (item !== null && item !== undefined) {
      if (typeof item === 'number' && Number.isFinite(item)) numeric = true;
      const s = String(item).trim();
      if (!s) continue;
      options.push(s);
      choices.push({ value: s, label: s });
    }
  }

  return {
    options: options.length > 0 ? options : undefined,
    choices: hasDistinctLabel && choices.length > 0 ? choices : undefined,
    numeric
  };
}

/**
 * The form schema, or null when the response is not one. Read-only fields (the field's `readOnly`, or listed in
 * `readOnlyFields`) are left out, as the backend sets them; with `keepReadOnly` (Edit) they are kept as
 * disabled fields.
 */
export function toModuleFormSchema(res: unknown, options: ModuleFormOptions = {}): ModuleFormSchema | null {
  if (!res || typeof res !== 'object') return null;
  const body = res as Record<string, unknown>;
  if (!Array.isArray(body['fields'])) return null;

  const readOnly = new Set(
    (Array.isArray(body['readOnlyFields']) ? body['readOnlyFields'] : [])
      .filter((k): k is string => typeof k === 'string')
      .map(k => k.toLowerCase())
  );
  const fields: MasterFieldConfig[] = [];
  const defaults: Record<string, unknown> = {};
  const numericKeys: string[] = [];

  for (const item of body['fields'] as unknown[]) {
    if (!item || typeof item !== 'object') continue;
    const f = item as Record<string, unknown>;
    const key = str(f['key']);
    if (!key) continue;
    const isReadOnly = f['readOnly'] === true || readOnly.has(key.toLowerCase());
    if (isReadOnly && !options.keepReadOnly) continue;

    const type = FIELD_TYPES[(str(f['type']) ?? 'text').toLowerCase()] ?? 'text';
    const extensions = Array.isArray(f['allowedExtensions'])
      ? (f['allowedExtensions'] as unknown[]).filter((e): e is string => typeof e === 'string' && e.trim() !== '')
          .map(e => (e.trim().startsWith('.') ? e.trim() : `.${e.trim()}`).toLowerCase())
      : undefined;
    const parsedOptions = parseFieldOptions(f['options']);
    if (parsedOptions.numeric) numericKeys.push(key);

    fields.push({
      key,
      label: str(f['label']) ?? humanize(key),
      type,
      required: f['required'] === true,
      placeholder: str(f['placeholder']),
      minLength: num(f['minLength']),
      maxLength: num(f['maxLength']),
      min: num(f['min']) ?? num(f['minValue']),
      options: parsedOptions.options,
      choices: parsedOptions.choices,
      allowedExtensions: extensions && extensions.length > 0 ? extensions : undefined,
      maxFileSizeMb: num(f['maxFileSizeMb']),
      rows: type === 'textarea' ? 4 : undefined,
      colSpan: 3,
      hint: str(f['hint']),
      ...(isReadOnly ? { readOnly: true } : {})
    });

    if (f['defaultValue'] !== undefined && f['defaultValue'] !== null) defaults[key] = f['defaultValue'];
    else if (type === 'boolean') defaults[key] = false;
    else if (type === 'multiselect') defaults[key] = [];
  }

  const rawValues = body['values'];
  const values = rawValues && typeof rawValues === 'object' && !Array.isArray(rawValues)
    ? (rawValues as Record<string, unknown>)
    : undefined;
  const submit = body['submitAction'];
  const contentType = submit && typeof submit === 'object' ? str((submit as Record<string, unknown>)['contentType']) : undefined;
  return {
    title: str(body['title']),
    fields,
    defaults,
    submitAction: parseApiAction(submit),
    multipart: (contentType ?? '').toLowerCase().startsWith('multipart/') || fields.some(f => f.type === 'file'),
    ...(numericKeys.length > 0 ? { numericKeys } : {}),
    ...(values ? { values } : {})
  };
}

/** A text value with surrounding spaces removed; blank and missing values are left out of the request. */
function cleaned(value: unknown): unknown {
  if (typeof value === 'string') return value.trim() || undefined;
  if (Array.isArray(value) && value.length === 0) return undefined;
  return value ?? undefined;
}

function toTypedValue(value: unknown, numeric: boolean): unknown {
  if (!numeric) return value;
  if (Array.isArray(value)) {
    return value.map(item => (typeof item === 'string' && NUMERIC_RE.test(item.trim()) ? Number(item.trim()) : item));
  }
  return typeof value === 'string' && NUMERIC_RE.test(value.trim()) ? Number(value.trim()) : value;
}

/**
 * The request body for the entered values: FormData (files as files, others as text) or a JSON object. Read-only
 * fields are left out: the backend keeps their stored value.
 */
export function toModuleFormBody(schema: ModuleFormSchema, values: Record<string, unknown>): FormData | Record<string, unknown> {
  const sent = schema.fields.filter(f => !f.readOnly);
  if (!schema.multipart) {
    const numericSet = new Set(schema.numericKeys ?? []);
    const json: Record<string, unknown> = {};
    for (const f of sent) {
      const v = cleaned(values[f.key]);
      if (v !== undefined) json[f.key] = toTypedValue(v, numericSet.has(f.key));
    }
    return json;
  }
  const fd = new FormData();
  for (const f of sent) {
    const v = cleaned(values[f.key]);
    if (v === undefined) continue;
    if (typeof File !== 'undefined' && v instanceof File) fd.append(f.key, v, v.name);
    else if (Array.isArray(v)) v.forEach(item => fd.append(f.key, String(item)));
    else fd.append(f.key, String(v));
  }
  return fd;
}
