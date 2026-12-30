/**
 * Global form-level input-time validation matching the backend `FormFieldValidationRule` contract:
 * `{ minLength, maxLength, minValue, maxValue, regexPattern, customErrorMessage, allowedExtensions, maxFileSizeMb }`.
 *
 * Used uniformly across static and dynamic forms on input/change and pre-submit checks.
 */
export interface BackendFieldValidationRule {
  minLength?: number | null;
  maxLength?: number | null;
  minValue?: number | null;
  maxValue?: number | null;
  regexPattern?: string | null;
  customErrorMessage?: string | null;
  allowedExtensions?: string | string[] | null;
  maxFileSizeMb?: number | null;
}

export interface ValidatableFormField {
  key?: string;
  label: string;
  type?: string;
  required?: boolean;
  validation?: BackendFieldValidationRule | null;
}

export interface FieldValidationOptions {
  /** Override `field.required` (e.g. conditional mandatory evaluation). */
  required?: boolean;
  /** Normalize value casing before testing regex/length rules (e.g. PAN / IFSC). */
  transform?: 'upper' | 'lower' | 'trim';
  /** Override display label in fallback error messages. */
  customLabel?: string;
  /** Override email pattern when a screen uses a domain-specific check. */
  emailPattern?: RegExp;
  /** Pre-computed allowed extensions list (overrides `field.validation.allowedExtensions`). */
  allowedExtensions?: string[];
  /** Pre-computed max file size in MB (overrides `field.validation.maxFileSizeMb`). */
  maxSizeMb?: number;
  /** Inclusive lower date bound (`YYYY-MM-DD`) when validating `date` inputs. */
  minDate?: string;
  /** Inclusive upper date bound (`YYYY-MM-DD`) when validating `date` inputs. */
  maxDate?: string;
}

const DEFAULT_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Returns the local calendar date in `YYYY-MM-DD` form. */
export function localTodayIso(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Parses `YYYY-MM-DD` (or `DD/MM/YYYY` / `DD-MM-YYYY`) into a strict `YYYY-MM-DD` calendar date, or null if invalid. */
export function normalizeDateIso(raw: string): string | null {
  const text = raw.trim();
  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(text);
  const dmyMatch = !isoMatch ? /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/.exec(text) : null;
  if (!isoMatch && !dmyMatch) return null;

  const year = Number(isoMatch ? isoMatch[1] : dmyMatch![3]);
  const month = Number(isoMatch ? isoMatch[2] : dmyMatch![2]);
  const day = Number(isoMatch ? isoMatch[3] : dmyMatch![1]);
  if (month < 1 || month > 12 || day < 1 || day > 31) return null;

  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() !== month - 1 ||
    probe.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function formatDisplayDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : iso;
}

export function normalizeAllowedExtensions(raw: string | string[] | null | undefined): string[] {
  if (!raw) return [];
  const items = Array.isArray(raw) ? raw : raw.split(',');
  return items
    .map(ext => ext.trim().toLowerCase())
    .filter(Boolean)
    .map(ext => (ext.startsWith('.') ? ext : `.${ext}`));
}

/**
 * An "allowed extensions" text as the backend stores it: `pdf, JPG;.png` -> `.pdf,.jpg,.png`. Every extension gets
 * its leading dot, lower case, duplicates dropped; commas, semicolons and spaces all separate. Empty stays empty.
 */
export function formatExtensionList(raw: string | null | undefined): string {
  const exts = String(raw ?? '')
    .split(/[\s,;]+/)
    .map(e => e.replace(/^\.+/, '').trim().toLowerCase())
    .filter(Boolean)
    .map(e => `.${e}`);
  return [...new Set(exts)].join(',');
}
/** True for a form field holding allowed extensions (`allowedExtensions`, any case). */
export function isExtensionListField(key: string | null | undefined): boolean {
  return (key ?? '').toLowerCase() === 'allowedextensions';
}
export function compileValidationRegex(pattern: string | null | undefined): RegExp | null {
  const trimmed = pattern?.trim();
  if (!trimmed) return null;
  try {
    const flags = trimmed.includes('\\p{') ? 'u' : undefined;
    return new RegExp(trimmed, flags);
  } catch {
    return null;
  }
}

export function hasFormatConstraints(rule: BackendFieldValidationRule | null | undefined): boolean {
  if (!rule) return false;
  return (
    rule.minLength != null ||
    rule.maxLength != null ||
    rule.minValue != null ||
    rule.maxValue != null ||
    !!rule.regexPattern?.trim() ||
    normalizeAllowedExtensions(rule.allowedExtensions).length > 0 ||
    (rule.maxFileSizeMb != null && rule.maxFileSizeMb > 0)
  );
}

function isBlankValue(value: unknown, fieldType?: string): boolean {
  if (value === null || value === undefined || value === false) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  if (fieldType === 'file' && typeof value === 'object') {
    const fileObj = value as { name?: string; fileName?: string };
    return !fileObj.name && !fileObj.fileName;
  }
  return false;
}

function validateFileInput(
  label: string,
  value: unknown,
  allowed: string[],
  maxMb: number | undefined,
  customMessage: string | undefined
): string | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const fileLike = value as { name?: string; fileName?: string; size?: number | string; sizeBytes?: number };
  const fileName = (fileLike.name || fileLike.fileName || '').trim();
  if (!fileName) return undefined;

  if (allowed.length > 0) {
    const dot = fileName.lastIndexOf('.');
    const ext = dot >= 0 ? fileName.slice(dot).toLowerCase() : '';
    if (!ext || !allowed.includes(ext)) {
      const displayExts = allowed.map(e => e.replace(/^\./, '').toUpperCase()).join(', ');
      return customMessage ?? `${label}: only ${displayExts} files are allowed.`;
    }
  }

  if (maxMb && maxMb > 0) {
    const bytes = typeof fileLike.sizeBytes === 'number'
      ? fileLike.sizeBytes
      : typeof fileLike.size === 'number'
        ? fileLike.size
        : undefined;
    if (bytes !== undefined && bytes > maxMb * 1024 * 1024) {
      return customMessage ?? `${label} must be ${maxMb} MB or smaller.`;
    }
  }

  return undefined;
}

/**
 * Validates one field value at input time or submit time against backend `FormFieldValidationRule` metadata.
 * Returns `undefined` when valid.
 */
export function validateFormFieldInput(
  field: ValidatableFormField,
  value: unknown,
  options: FieldValidationOptions = {}
): string | undefined {
  const label = options.customLabel ?? field.label;
  const type = (field.type ?? 'text').toLowerCase();
  const rule = field.validation ?? {};
  const customMessage = rule.customErrorMessage?.trim() || undefined;
  const required = options.required ?? !!field.required;

  if (isBlankValue(value, type)) {
    if (!required) return undefined;
    // When only customErrorMessage is configured (no separate length/regex/date rule), show it on blank required input too.
    if (!hasFormatConstraints(rule) && options.minDate == null && options.maxDate == null && customMessage) {
      return customMessage;
    }
    return type === 'file' ? `Please upload ${label}.` : `${label} is required.`;
  }

  if (type === 'file') {
    const allowed = options.allowedExtensions ?? normalizeAllowedExtensions(rule.allowedExtensions);
    const maxMb = options.maxSizeMb ?? (rule.maxFileSizeMb ?? undefined);
    return validateFileInput(label, value, allowed, maxMb, customMessage);
  }

  if (Array.isArray(value) || typeof value === 'boolean') {
    return undefined;
  }

  let text = String(value).trim();
  if (options.transform === 'upper') text = text.toUpperCase();
  else if (options.transform === 'lower') text = text.toLowerCase();

  if (type === 'date') {
    const iso = normalizeDateIso(text);
    if (!iso) {
      return customMessage ?? `Enter a valid date for ${label}.`;
    }
    if (options.minDate && iso < options.minDate) {
      return customMessage ?? `${label} must be on or after ${formatDisplayDate(options.minDate)}.`;
    }
    if (options.maxDate && iso > options.maxDate) {
      return customMessage ?? (
        options.maxDate === localTodayIso()
          ? `${label} cannot be in the future.`
          : `${label} must be on or before ${formatDisplayDate(options.maxDate)}.`
      );
    }
    return undefined;
  }

  if (type === 'number' || type === 'currency') {
    const cleanNumText = type === 'currency' ? text.replace(/[₹,\s]/g, '') : text;
    const numeric = Number(cleanNumText);
    if (!Number.isFinite(numeric)) {
      return customMessage ?? `${label} must be a number.`;
    }
    if (rule.minValue != null && numeric < rule.minValue) {
      return customMessage ?? `${label} must be at least ${rule.minValue}.`;
    }
    if (rule.maxValue != null && numeric > rule.maxValue) {
      return customMessage ?? `${label} must be at most ${rule.maxValue}.`;
    }
  } else {
    if (type === 'email') {
      const emailRe = options.emailPattern ?? DEFAULT_EMAIL_RE;
      if (!emailRe.test(text)) {
        return customMessage ?? `Enter a valid e-mail address for ${label}.`;
      }
    }
    if (rule.minLength != null && text.length < rule.minLength) {
      return customMessage ?? `${label} must have at least ${rule.minLength} characters.`;
    }
    if (rule.maxLength != null && text.length > rule.maxLength) {
      return customMessage ?? `${label} must have at most ${rule.maxLength} characters.`;
    }
  }

  if (rule.regexPattern) {
    const re = compileValidationRegex(rule.regexPattern);
    if (re && !re.test(text)) {
      return customMessage ?? `${label} is not in the expected format.`;
    }
  }

  return undefined;
}
