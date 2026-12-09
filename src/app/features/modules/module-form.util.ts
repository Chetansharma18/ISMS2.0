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

function optionsOf(raw: unknown): string[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list = raw
    .map(o => (o && typeof o === 'object' ? (o as Record<string, unknown>)['value'] ?? (o as Record<string, unknown>)['label'] : o))
    .filter(o => o !== null && o !== undefined)
    .map(o => String(o));
  return list.length > 0 ? list : undefined;
}

/**
 * The form schema, or null when the response is not one. Read-only fields (the field's `readOnly`, or listed in
 * `readOnlyFields`) are left out: the backend sets them.
 */
export function toModuleFormSchema(res: unknown): ModuleFormSchema | null {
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

  for (const item of body['fields'] as unknown[]) {
    if (!item || typeof item !== 'object') continue;
    const f = item as Record<string, unknown>;
    const key = str(f['key']);
    if (!key || f['readOnly'] === true || readOnly.has(key.toLowerCase())) continue;

    const type = FIELD_TYPES[(str(f['type']) ?? 'text').toLowerCase()] ?? 'text';
    const extensions = Array.isArray(f['allowedExtensions'])
      ? (f['allowedExtensions'] as unknown[]).filter((e): e is string => typeof e === 'string' && e.trim() !== '')
          .map(e => (e.trim().startsWith('.') ? e.trim() : `.${e.trim()}`).toLowerCase())
      : undefined;

    fields.push({
      key,
      label: str(f['label']) ?? humanize(key),
      type,
      required: f['required'] === true,
      placeholder: str(f['placeholder']),
      minLength: num(f['minLength']),
      maxLength: num(f['maxLength']),
      min: num(f['min']) ?? num(f['minValue']),
      options: optionsOf(f['options']),
      allowedExtensions: extensions && extensions.length > 0 ? extensions : undefined,
      maxFileSizeMb: num(f['maxFileSizeMb']),
      rows: type === 'textarea' ? 4 : undefined,
      colSpan: 3
    });

    if (f['defaultValue'] !== undefined && f['defaultValue'] !== null) defaults[key] = f['defaultValue'];
    else if (type === 'boolean') defaults[key] = false;
    else if (type === 'multiselect') defaults[key] = [];
  }

  const submit = body['submitAction'];
  const contentType = submit && typeof submit === 'object' ? str((submit as Record<string, unknown>)['contentType']) : undefined;
  return {
    title: str(body['title']),
    fields,
    defaults,
    submitAction: parseApiAction(submit),
    multipart: (contentType ?? '').toLowerCase().startsWith('multipart/') || fields.some(f => f.type === 'file')
  };
}

/** A text value with surrounding spaces removed; blank and missing values are left out of the request. */
function cleaned(value: unknown): unknown {
  if (typeof value === 'string') return value.trim() || undefined;
  if (Array.isArray(value) && value.length === 0) return undefined;
  return value ?? undefined;
}

/** The request body for the entered values: FormData (files as files, others as text) or a JSON object. */
export function toModuleFormBody(schema: ModuleFormSchema, values: Record<string, unknown>): FormData | Record<string, unknown> {
  if (!schema.multipart) {
    const json: Record<string, unknown> = {};
    for (const f of schema.fields) {
      const v = cleaned(values[f.key]);
      if (v !== undefined) json[f.key] = v;
    }
    return json;
  }
  const fd = new FormData();
  for (const f of schema.fields) {
    const v = cleaned(values[f.key]);
    if (v === undefined) continue;
    if (typeof File !== 'undefined' && v instanceof File) fd.append(f.key, v, v.name);
    else if (Array.isArray(v)) v.forEach(item => fd.append(f.key, String(item)));
    else fd.append(f.key, String(v));
  }
  return fd;
}

function tableCategoryChoicesOf(raw: unknown): { value: string; label: string; prefix?: string }[] | undefined {
  if (!Array.isArray(raw)) return undefined;
  const list: { value: string; label: string; prefix?: string }[] = [];
  for (const item of raw) {
    if (item && typeof item === 'object') {
      const obj = item as Record<string, unknown>;
      const rawVal = obj['value'] ?? obj['id'];
      const rawLbl = obj['label'] ?? obj['name'] ?? obj['category'];
      const value = rawVal !== null && rawVal !== undefined ? String(rawVal).trim() : '';
      const text = rawLbl !== null && rawLbl !== undefined ? String(rawLbl).trim() : '';
      if (!value && !text) continue;
      const finalValue = value || text;
      list.push(
        text && value && text !== value
          ? { value: finalValue, label: text, prefix: value }
          : { value: finalValue, label: text || value }
      );
    } else if (item !== null && item !== undefined) {
      const s = String(item).trim();
      if (s) list.push({ value: s, label: s });
    }
  }
  return list.length > 0 ? list : undefined;
}

/**
 * Enables search and split `{prefix, label}` display on Table List's `tableCategoryId` select field
 * without affecting any other module or dropdown.
 */
export function withTableListCategoryDropdown(schema: ModuleFormSchema, res: unknown): ModuleFormSchema {
  if (!res || typeof res !== 'object') return schema;
  const rawFields = (res as Record<string, unknown>)['fields'];
  if (!Array.isArray(rawFields)) return schema;
  const rawCat = rawFields.find(
    f => f && typeof f === 'object' && String((f as Record<string, unknown>)['key'] ?? '').toLowerCase() === 'tablecategoryid'
  ) as Record<string, unknown> | undefined;
  const choices = rawCat ? tableCategoryChoicesOf(rawCat['options']) : undefined;
  return {
    ...schema,
    fields: schema.fields.map(field =>
      field.key.toLowerCase() === 'tablecategoryid'
        ? { ...field, searchable: true, ...(choices ? { choices } : {}) }
        : field
    )
  };
}
