import type { BadgeVariant } from '../../../shared';
import type { CourseFinance, CourseFinanceRequest, FinanceForm, FinanceFormField, FinanceStatus, SchemeFinance, SchemeFinanceRequest } from './finance.models';

export const FINANCE_STATUS_BADGE: Record<FinanceStatus, BadgeVariant> = {
  Draft: 'neutral',
  Approved: 'success',
  Superseded: 'info'
};

/** The residential categories a course can price a hostel fee H for, when the form does not list them. */
export const RESIDENTIAL_CATEGORIES: readonly string[] = ['X', 'Y', 'Z'];

/** "12,34,567" (Indian grouping, paise only when there are some). */
export function inr(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '-';
}

/** "2026-11-18" -> "18.11.2026". */
export function dmy(value: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '-';
}

/** A UTC time from the backend as "18.11.2026 14:05" in India time; "-" when there is none. */
export function dmyTime(value: string | null | undefined): string {
  if (!value) return '-';
  const d = new Date(/[zZ]|[+-]\d{2}:?\d{2}$/.test(value) ? value : `${value}Z`);
  if (Number.isNaN(d.getTime())) return '-';
  const ist = new Date(d.getTime() + 5.5 * 3600_000).toISOString();
  return `${ist.slice(8, 10)}.${ist.slice(5, 7)}.${ist.slice(0, 4)} ${ist.slice(11, 16)}`;
}

/** "18.11.2026 - 31.07.2027", or "from 18.11.2026" while open-ended. */
export function validity(from: string, to: string | null): string {
  return to ? `${dmy(from)} - ${dmy(to)}` : `from ${dmy(from)}`;
}

const num = (v: string): number | null => {
  const t = v.trim();
  if (!t) return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
};

const text = (v: string): string | null => (v.trim() ? v.trim() : null);

/** One field of a backend form by its key. */
export function fieldOf(form: FinanceForm | null | undefined, key: string): FinanceFormField | undefined {
  return form?.fields.find(f => f.key === key);
}

// ------------------------------------------------------------------ Scheme Finance

/** A Scheme Finance draft as edited on screen: the scheme, its budget and a remark (dates and EOI are set by the system). */
export interface SchemeFinanceForm {
  schemeId: string;
  budget: string;
  remark: string;
}

export function newSchemeForm(): SchemeFinanceForm {
  return { schemeId: '', budget: '', remark: '' };
}

export function toSchemeForm(r: SchemeFinance): SchemeFinanceForm {
  return { schemeId: String(r.schemeId), budget: String(r.budget), remark: r.remark ?? '' };
}

/** What must be fixed before saving; empty = can be saved. */
export function schemeFormErrors(f: SchemeFinanceForm, creating: boolean): string[] {
  const errors: string[] = [];
  if (creating && !f.schemeId) errors.push('Choose the scheme.');
  const budget = num(f.budget);
  if (budget === null || budget <= 0) errors.push('Enter the budget (more than 0).');
  if (f.remark.length > 1000) errors.push('The remark can be at most 1000 characters.');
  return errors;
}

export function toSchemeRequest(f: SchemeFinanceForm, creating: boolean): SchemeFinanceRequest {
  return { ...(creating ? { schemeId: num(f.schemeId) } : {}), budget: num(f.budget), remark: text(f.remark) };
}

// ------------------------------------------------------------------ Course Finance

/** One residential category on the course form: priced or not, and its hostel fee H. */
export interface HostelForm {
  residentialCategory: string;
  priced: boolean;
  hostelFeeH: string;
}

/** A Course Finance draft as edited on screen: the fees of a course for a published EOI. Days, code and hours are in Course Master. */
export interface CourseFinanceForm {
  eoiId: string;
  courseId: string;
  batchSize: string;
  allowNonResidential: boolean;
  allowResidential: boolean;
  classFeeC: string;
  /** Every residential category, priced or not (only priced ones are sent). */
  hostels: HostelForm[];
  remark: string;
}

const hostelsOf = (categories: readonly string[], saved: { residentialCategory: string; hostelFeeH: number }[] = []): HostelForm[] =>
  [...new Set([...categories, ...saved.map(h => h.residentialCategory)])].map(c => {
    const h = saved.find(x => x.residentialCategory === c);
    return { residentialCategory: c, priced: !!h, hostelFeeH: h ? String(h.hostelFeeH) : '' };
  });

export function newCourseForm(categories: readonly string[] = RESIDENTIAL_CATEGORIES): CourseFinanceForm {
  return {
    eoiId: '', courseId: '', batchSize: '30', allowNonResidential: true, allowResidential: false, classFeeC: '',
    hostels: hostelsOf(categories), remark: ''
  };
}

export function toCourseForm(r: CourseFinance, categories: readonly string[] = RESIDENTIAL_CATEGORIES): CourseFinanceForm {
  return {
    eoiId: String(r.eoiId), courseId: String(r.courseId), batchSize: String(r.batchSize), allowNonResidential: r.allowNonResidential,
    allowResidential: r.allowResidential, classFeeC: String(r.classFeeC), hostels: hostelsOf(categories, r.hostels), remark: r.remark ?? ''
  };
}

/** The residential categories the course form offers (its hostels group), else X, Y, Z. */
export function categoriesOf(form: FinanceForm | null | undefined): string[] {
  const options = fieldOf(form, 'hostels')?.items?.find(i => i.key === 'residentialCategory')?.options;
  return options?.length ? options.map(o => o.value) : [...RESIDENTIAL_CATEGORIES];
}

/**
 * The chosen course as Course Master holds it (the form's info field), and which modes can be priced: a mode whose
 * days Course Master lacks is read-only on the form.
 */
export function courseFacts(form: FinanceForm | null | undefined): { info: string | null; nrOpen: boolean; rOpen: boolean; nrHint: string; rHint: string } {
  const nr = fieldOf(form, 'allowNonResidential');
  const r = fieldOf(form, 'allowResidential');
  return {
    info: fieldOf(form, 'course')?.hint ?? null,
    nrOpen: !nr?.readOnly,
    rOpen: !r?.readOnly,
    nrHint: nr?.hint ?? '',
    rHint: r?.hint ?? ''
  };
}

/** Switches off a mode the chosen course cannot be priced for (no days in Course Master). */
export function fitModes(f: CourseFinanceForm, facts: { nrOpen: boolean; rOpen: boolean }): void {
  if (!facts.nrOpen) f.allowNonResidential = false;
  if (!facts.rOpen) f.allowResidential = false;
  if (!f.allowNonResidential && !f.allowResidential) {
    if (facts.nrOpen) f.allowNonResidential = true;
    else if (facts.rOpen) f.allowResidential = true;
  }
}

export function courseFormErrors(f: CourseFinanceForm, creating: boolean): string[] {
  const errors: string[] = [];
  if (creating && !f.eoiId) errors.push('Choose the published EOI.');
  if (creating && !f.courseId) errors.push('Choose the course.');
  const size = num(f.batchSize);
  if (size === null || !Number.isInteger(size) || size < 1 || size > 100) errors.push('Trainees per batch must be a whole number from 1 to 100.');
  if (!f.allowNonResidential && !f.allowResidential) errors.push('Price the course non-residential, residential or both.');
  const c = num(f.classFeeC);
  if (c === null || c <= 0) errors.push('Enter the class fee C.');
  if (f.allowResidential) {
    const priced = f.hostels.filter(h => h.priced);
    if (priced.length === 0) errors.push('Choose at least one residential category.');
    for (const h of priced) if ((num(h.hostelFeeH) ?? 0) <= 0) errors.push(`Enter the hostel fee H of R.Cat ${h.residentialCategory}.`);
  }
  if (f.remark.length > 1000) errors.push('The remark can be at most 1000 characters.');
  return errors;
}

export function toCourseRequest(f: CourseFinanceForm, creating: boolean): CourseFinanceRequest {
  return {
    ...(creating ? { eoiId: num(f.eoiId), courseId: num(f.courseId) } : {}),
    batchSize: num(f.batchSize),
    allowNonResidential: f.allowNonResidential,
    allowResidential: f.allowResidential,
    classFeeC: num(f.classFeeC),
    hostels: f.allowResidential
      ? f.hostels.filter(h => h.priced && (num(h.hostelFeeH) ?? 0) > 0).map(h => ({ residentialCategory: h.residentialCategory, hostelFeeH: num(h.hostelFeeH) }))
      : [],
    remark: text(f.remark)
  };
}

/** T = C + H and cost per batch = T x trainees per batch, as the form is filled (the server works out the saved values). */
export function coursePreview(f: CourseFinanceForm): { mode: string; t: number; batch: number }[] {
  const c = num(f.classFeeC) ?? 0;
  const size = num(f.batchSize) ?? 0;
  const rows: { mode: string; t: number; batch: number }[] = [];
  if (c <= 0 || size <= 0) return rows;
  if (f.allowNonResidential) rows.push({ mode: 'NR', t: c, batch: c * size });
  if (f.allowResidential)
    for (const h of f.hostels) {
      const fee = num(h.hostelFeeH) ?? 0;
      if (h.priced && fee > 0) rows.push({ mode: `R - R.Cat ${h.residentialCategory}`, t: c + fee, batch: (c + fee) * size });
    }
  return rows;
}
