import type { SdcField, SdcFile, SdcValues } from './sdc-api.models';

/*
 * Pure helpers of the SDC forms (no I/O). The backend checks every answer again on save and submit; these only decide
 * what the screen shows and what it sends.
 */

/** Fields that are files (uploaded separately, never in the answers object). */
export function isFileField(f: SdcField): boolean {
  return f.fieldType === 'file' || f.fieldType === 'photo';
}

/** Fields that take an answer in the answers object (not headings, not files). */
export function isAnswered(f: SdcField): boolean {
  return !isFileField(f) && f.fieldType !== 'heading';
}

export interface SdcSection {
  title: string;
  fields: SdcField[];
}

/** The fields in display order, grouped by section name in the order the sections first appear. */
export function sectionsOf(fields: readonly SdcField[]): SdcSection[] {
  const ordered = [...fields].sort((a, b) => (a.displayOrder ?? 0) - (b.displayOrder ?? 0));
  const sections: SdcSection[] = [];
  for (const f of ordered) {
    const title = (f.sectionName ?? '').trim() || 'Details';
    let section = sections.find(s => s.title === title);
    if (!section) sections.push((section = { title, fields: [] }));
    section.fields.push(f);
  }
  return sections;
}

/** Grid span class of a field (Form Manager colSpan 1-12; textarea, gps, photos and headings take the row on small screens). */
export function spanClass(f: SdcField): string {
  const span = Math.min(12, Math.max(1, Math.round(f.colSpan ?? 12)));
  if (span >= 12 || f.fieldType === 'heading') return 'col-span-12';
  if (span >= 9) return 'col-span-12 md:col-span-9';
  if (span >= 6) return 'col-span-12 md:col-span-6';
  if (span >= 4) return 'col-span-12 sm:col-span-6 md:col-span-4';
  return 'col-span-12 sm:col-span-6 md:col-span-3';
}

// ------------------------------------------------------------------ visibility (same rules as backend FormVisibility)

/** A value as conditions compare it: 'true' / 'false', numbers, the text; null when empty. */
export function textOf(value: unknown): string | null {
  if (value === null || value === undefined) return null;
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (typeof value === 'number') return Number.isFinite(value) ? String(value) : null;
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.length === 0 ? null : JSON.stringify(value);
  return JSON.stringify(value);
}

function normalize(v: string | null): string {
  if (v === null || v === '') return '';
  const n = Number(v);
  return v.trim() !== '' && Number.isFinite(n) ? String(n) : v.toLowerCase();
}

function splitOutsideQuotes(text: string, separator: string): string[] {
  const parts: string[] = [];
  let current = '';
  let quote: string | null = null;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quote === null && (c === "'" || c === '"')) quote = c;
    else if (quote === c) quote = null;
    if (quote === null && text.startsWith(separator, i)) {
      parts.push(current);
      current = '';
      i += separator.length - 1;
      continue;
    }
    current += c;
  }
  if (quote !== null) throw new Error('a quote is not closed');
  parts.push(current);
  return parts;
}

function indexOutsideQuotes(text: string, token: string): number {
  let quote: string | null = null;
  for (let i = 0; i < text.length - 1; i++) {
    const c = text[i];
    if (quote === null && (c === "'" || c === '"')) quote = c;
    else if (quote === c) quote = null;
    else if (quote === null && text.startsWith(token, i)) return i;
  }
  return -1;
}

function literalOf(raw: string): string | null {
  if (raw.length >= 2 && ((raw[0] === "'" && raw.endsWith("'")) || (raw[0] === '"' && raw.endsWith('"')))) return raw.slice(1, -1);
  if (raw === 'true' || raw === 'false') return raw;
  if (raw === 'null') return null;
  if (raw.trim() !== '' && Number.isFinite(Number(raw))) return raw;
  throw new Error(`'${raw}' is not a literal`);
}

/**
 * True when a field with this condition is shown. Comparisons (`name == literal`, `name != literal`, `name`) joined by
 * `&&` and `||` (`&&` binds tighter). Names are field keys or `ctx.*` values. A condition that does not parse is shown
 * (the backend refuses such a condition when the form is published).
 */
export function isVisible(condition: string | null | undefined, values: SdcValues, ctx: Record<string, unknown> = {}): boolean {
  if (!condition || !condition.trim()) return true;
  const read = (name: string): string | null => {
    if (name.toLowerCase().startsWith('ctx.')) {
      const key = Object.keys(ctx).find(k => k.toLowerCase() === name.slice(4).toLowerCase());
      return textOf(key === undefined ? null : ctx[key]);
    }
    const key = Object.keys(values).find(k => k.toLowerCase() === name.toLowerCase());
    return textOf(key === undefined ? null : values[key]);
  };
  try {
    return splitOutsideQuotes(condition, '||').some(orPart =>
      splitOutsideQuotes(orPart, '&&').every(raw => {
        const part = raw.trim();
        if (!part) throw new Error('a comparison is empty');
        let at = indexOutsideQuotes(part, '==');
        let op = '==';
        if (at < 0) {
          at = indexOutsideQuotes(part, '!=');
          op = '!=';
        }
        if (at < 0) {
          const v = read(part);
          return !!v && v !== 'false' && v !== '0';
        }
        const equal = normalize(read(part.slice(0, at).trim())) === normalize(literalOf(part.slice(at + 2).trim()));
        return op === '==' ? equal : !equal;
      })
    );
  } catch {
    return true;
  }
}

// ------------------------------------------------------------------ answers

export interface GpsValue {
  latitude: number;
  longitude: number;
}

export function gpsOf(value: unknown): GpsValue | null {
  if (!value || typeof value !== 'object') return null;
  const v = value as Record<string, unknown>;
  const lat = Number(v['latitude']);
  const lng = Number(v['longitude']);
  return Number.isFinite(lat) && Number.isFinite(lng) ? { latitude: lat, longitude: lng } : null;
}

/** An answer in the shape the backend expects for its field type; null for an empty answer (clears it). */
export function answerOf(f: SdcField, value: unknown): unknown {
  if (value === undefined || value === null) return null;
  switch (f.fieldType) {
    case 'number': {
      if (value === '') return null;
      const n = Number(value);
      return Number.isFinite(n) ? n : value;
    }
    case 'checkbox':
      return value === true || value === 'true';
    case 'multiselect':
      return Array.isArray(value) ? (value.length ? value.map(String) : null) : null;
    case 'master-select':
    case 'select':
    case 'radio':
      return value === '' ? null : String(value);
    case 'gps':
      return gpsOf(value);
    default:
      return typeof value === 'string' ? (value.trim() === '' ? null : value) : value;
  }
}

/** The answers object a save sends: every editable answered field (read-only fields come from their source). */
export function answersPayload(fields: readonly SdcField[], values: SdcValues): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    if (!isAnswered(f) || f.readOnly) continue;
    out[f.fieldKey] = answerOf(f, values[f.fieldKey]);
  }
  return out;
}

/** The file input `accept` of a file / photo field: its allowed extensions, else JPG / PNG for photos. */
export function acceptOf(f: SdcField): string {
  const allowed = (f.validation?.allowedExtensions ?? '').trim();
  if (allowed) return allowed;
  return f.fieldType === 'photo' ? '.jpg,.jpeg,.png' : '';
}

/** "Max 1 file · PDF · up to 10 MB" for a file field. */
export function fileHint(f: SdcField): string {
  const parts: string[] = [];
  const min = f.minFiles ?? 0;
  const max = f.maxFiles ?? null;
  if (max !== null && min > 1) parts.push(`${min} to ${max} files`);
  else if (max !== null) parts.push(max === 1 ? '1 file' : `Up to ${max} files`);
  else if (min > 1) parts.push(`At least ${min} files`);
  const ext = (f.validation?.allowedExtensions ?? '').split(',').map(e => e.trim().replace(/^\./, '').toUpperCase()).filter(Boolean);
  if (ext.length) parts.push([...new Set(ext.map(e => (e === 'JPEG' ? 'JPG' : e)))].join(' / '));
  if (f.validation?.maxFileSizeMb) parts.push(`up to ${f.validation.maxFileSizeMb} MB`);
  return parts.join(' · ');
}

/** Whether another file can still be added to a field. */
export function canAddFile(f: SdcField, files: readonly SdcFile[] | undefined): boolean {
  return f.maxFiles === null || f.maxFiles === undefined || (files?.length ?? 0) < f.maxFiles;
}

/** Field key -> the first message of that field (the backend's blockers or a save's field errors). */
export function errorMap(errors: readonly { fieldKey?: string; field?: string; message: string }[] | null | undefined): Record<string, string> {
  const map: Record<string, string> = {};
  for (const e of errors ?? []) {
    const key = e.fieldKey ?? e.field;
    if (key && !(key in map)) map[key] = e.message;
  }
  return map;
}

/** "1.2 MB" / "340 KB". */
export function sizeLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '';
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
