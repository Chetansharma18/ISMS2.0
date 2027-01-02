import { ApiError } from '../../../../core/http/api-error';
import { formatDate } from '../../../../shared/utils/date.util';
import { answerOf, isVisible, sectionsOf } from '../../../sdc/api/sdc-form.util';
import type { EoiApplicationForm, EoiFormField, EoiFormFile } from '../scheme-form/eoi-apply.model';

/*
 * Pure helpers of the EOI Form (the shared Form Manager form "eoi-application"). Everything about a field comes from
 * the backend; the backend checks every answer again on save. These only decide what the screen shows and sends.
 */

export type EoiFormValues = Record<string, unknown>;
export type EoiFormRow = Record<string, unknown>;
/** Messages by the backend's field path ("trainingCentres[0].district"); FORM_ERROR for a general one. */
export type EoiFormErrors = Record<string, string>;

export const FORM_ERROR = '_form';
/** The backend's default (DynamicFormValidator.DefaultMaxRows). */
export const DEFAULT_MAX_ROWS = 50;

export interface EoiFormSection {
  title: string;
  fields: EoiFormField[];
}

export function eoiFormSections(fields: readonly EoiFormField[]): EoiFormSection[] {
  return sectionsOf(fields) as EoiFormSection[];
}

export const isTable = (f: EoiFormField): boolean => f.fieldType === 'table';
export const isFile = (f: EoiFormField): boolean => f.fieldType === 'file' || f.fieldType === 'photo';
export const isHeading = (f: EoiFormField): boolean => f.fieldType === 'heading';

/** The table's path for files and errors: "trainingPlacements.proofDocument". */
export const cellFileField = (table: EoiFormField, column: EoiFormField): string => `${table.fieldKey}.${column.fieldKey}`;
/** The backend's error path of a cell: "trainingCentres[0].district". */
export const cellPath = (table: EoiFormField, index: number, column: EoiFormField): string => `${table.fieldKey}[${index}].${column.fieldKey}`;

/** How many rows a table shows at least: all of them when fixed, else its minimum (at least one, to start typing). */
export function minShownRows(f: EoiFormField): number {
  if (f.fixedRows) return Math.max(f.minRows ?? 0, f.maxRows ?? 0, 1);
  return Math.max(f.minRows ?? 0, 1);
}

export const maxRows = (f: EoiFormField): number => f.maxRows ?? DEFAULT_MAX_ROWS;

/** The rows of a table answer, padded with empty rows up to `minShownRows`. */
export function tableRows(f: EoiFormField, value: unknown): EoiFormRow[] {
  const rows: EoiFormRow[] = Array.isArray(value)
    ? value.map(r => (r && typeof r === 'object' && !Array.isArray(r) ? { ...(r as EoiFormRow) } : {}))
    : [];
  while (rows.length < minShownRows(f)) rows.push({});
  return rows;
}

export const canAddRow = (f: EoiFormField, rows: readonly unknown[]): boolean => !f.fixedRows && rows.length < maxRows(f);
export const canRemoveRow = (f: EoiFormField, rows: readonly unknown[]): boolean => !f.fixedRows && rows.length > minShownRows(f);

const isEmptyCell = (v: unknown): boolean =>
  v === null || v === undefined || (typeof v === 'string' && v.trim() === '') || (Array.isArray(v) && v.length === 0);

export const isEmptyRow = (row: EoiFormRow): boolean => Object.values(row).every(isEmptyCell);

/** The values the editor starts with: the saved answers, every table with its shown rows. */
export function initialFormValues(form: EoiApplicationForm | null | undefined): EoiFormValues {
  if (!form) return {};
  const values: EoiFormValues = { ...(form.answers ?? {}) };
  for (const f of form.fields) if (isTable(f)) values[f.fieldKey] = tableRows(f, values[f.fieldKey]);
  return values;
}

/** A cell as the backend expects it: a file column holds the file id, the others their typed answer. */
function cellAnswer(column: EoiFormField, value: unknown): unknown {
  if (isFile(column)) {
    const id = Number(value);
    return value === null || value === undefined || value === '' || !Number.isInteger(id) ? null : id;
  }
  return answerOf(column, value);
}

/**
 * The `answers` a save sends: every editable field (files are uploaded on their own, headings have no answer). Table
 * rows that are entirely empty are left out, except in a table with fixed rows.
 */
export function formPayload(fields: readonly EoiFormField[], values: EoiFormValues): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    if (isHeading(f) || isFile(f) || f.readOnly) continue;
    if (isTable(f)) {
      const columns = (f.columns ?? []).filter(c => !isHeading(c) && !isTable(c));
      const rows = tableRows(f, values[f.fieldKey]).map(row =>
        Object.fromEntries(columns.map(c => [c.fieldKey, cellAnswer(c, row[c.fieldKey])])) as EoiFormRow
      );
      out[f.fieldKey] = f.fixedRows ? rows : rows.filter(r => !isEmptyRow(r));
      continue;
    }
    out[f.fieldKey] = answerOf(f, values[f.fieldKey]);
  }
  return out;
}

/** A copy of the values with one cell changed. */
export function withCell(values: EoiFormValues, table: EoiFormField, index: number, column: string, value: unknown): EoiFormValues {
  const rows = tableRows(table, values[table.fieldKey]).map((row, i) => (i === index ? { ...row, [column]: value } : row));
  return { ...values, [table.fieldKey]: rows };
}

export function withRowAdded(values: EoiFormValues, table: EoiFormField): EoiFormValues {
  const rows = tableRows(table, values[table.fieldKey]);
  return canAddRow(table, rows) ? { ...values, [table.fieldKey]: [...rows, {}] } : values;
}

export function withRowRemoved(values: EoiFormValues, table: EoiFormField, index: number): EoiFormValues {
  const rows = tableRows(table, values[table.fieldKey]);
  return canRemoveRow(table, rows) ? { ...values, [table.fieldKey]: rows.filter((_, i) => i !== index) } : values;
}

/** Errors without the ones of a table (its row indexes moved). */
export function withoutTableErrors(errors: EoiFormErrors, table: string): EoiFormErrors {
  return Object.fromEntries(Object.entries(errors).filter(([k]) => k !== table && !k.startsWith(`${table}[`)));
}

/** True when the field (or a cell, with the row's values) is shown. */
export function fieldShown(f: EoiFormField, values: EoiFormValues, ctx: Record<string, unknown> = {}): boolean {
  return isVisible(f.visibilityCondition, values, ctx);
}

// ---------------------------------------------------------------- backend errors

/**
 * The backend's 400 field errors by the form's paths. The keys may come prefixed ("answers.x", "body.x") or with
 * other casing; they are matched to the form's field and column keys.
 */
export function formErrorsFrom(error: unknown, fields: readonly EoiFormField[]): EoiFormErrors {
  if (!(error instanceof ApiError)) return {};
  const byKey = new Map(fields.map(f => [f.fieldKey.toLowerCase(), f]));
  const out: EoiFormErrors = {};
  for (const e of error.fieldErrors) {
    const path = normalizePath(e.field ?? '', byKey);
    const key = path ?? FORM_ERROR;
    if (!out[key]) out[key] = e.message;
  }
  return out;
}

function normalizePath(raw: string, byKey: Map<string, EoiFormField>): string | null {
  const parts = raw.trim().replace(/^\$\./, '').split('.').filter(Boolean);
  while (parts.length > 1 && !byKey.has(parts[0].replace(/\[.*$/, '').toLowerCase())) parts.shift();
  if (!parts.length) return null;
  const head = /^([^[]+)(\[\d+\])?$/.exec(parts[0]);
  const field = head ? byKey.get(head[1].toLowerCase()) : undefined;
  if (!head || !field) return null;
  let path = field.fieldKey + (head[2] ?? '');
  if (parts.length > 1) {
    const column = (field.columns ?? []).find(c => c.fieldKey.toLowerCase() === parts[1].toLowerCase());
    path += `.${column?.fieldKey ?? parts[1]}`;
  }
  return path;
}

// ---------------------------------------------------------------- read-only display

export const filesOf = (files: readonly EoiFormFile[] | null | undefined, field: string): EoiFormFile[] =>
  (files ?? []).filter(f => f.field.toLowerCase() === field.toLowerCase());

export function fileById(files: readonly EoiFormFile[] | null | undefined, id: unknown): EoiFormFile | null {
  const n = Number(id);
  return id === null || id === undefined || id === '' || !Number.isInteger(n) ? null : (files ?? []).find(f => f.id === n) ?? null;
}

/** An answer as text for the read-only views ('-' when empty). */
export function displayValue(f: EoiFormField, value: unknown, files: readonly EoiFormFile[] = []): string {
  if (isFile(f)) return fileById(files, value)?.fileName ?? '-';
  if (isEmptyCell(value)) return '-';
  const label = (v: unknown) => (f.options ?? []).find(o => String(o.value) === String(v))?.label ?? String(v);
  switch (f.fieldType) {
    case 'checkbox':
      return value === true || value === 'true' ? 'Yes' : 'No';
    case 'multiselect':
      return Array.isArray(value) ? value.map(label).join(', ') : label(value);
    case 'select':
    case 'radio':
    case 'master-select':
      return label(value);
    case 'number': {
      const n = Number(value);
      return Number.isFinite(n) ? new Intl.NumberFormat('en-IN', { maximumFractionDigits: 2 }).format(n) : String(value);
    }
    case 'date':
      return formatDate(String(value));
    case 'gps': {
      const g = value as { latitude?: unknown; longitude?: unknown };
      return g && typeof g === 'object' ? `${g.latitude ?? '-'}, ${g.longitude ?? '-'}` : String(value);
    }
    default:
      return String(value);
  }
}
