import type { BadgeVariant } from '../../../shared';
import type { CourseFinance, CourseFinanceRequest, FinanceStatus, SchemeFinance, SchemeFinanceRequest } from './finance.models';

export const FINANCE_STATUS_BADGE: Record<FinanceStatus, BadgeVariant> = {
  Draft: 'neutral',
  Approved: 'success',
  Superseded: 'info'
};

/** "12,34,567" (Indian grouping, paise only when there are some). */
export function inr(value: number | null | undefined): string {
  return typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString('en-IN', { maximumFractionDigits: 2 }) : '-';
}

/** "2026-11-18" -> "18.11.2026". */
export function dmy(value: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(value ?? '');
  return m ? `${m[3]}.${m[2]}.${m[1]}` : '-';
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

// ------------------------------------------------------------------ Scheme Finance

/** A Scheme Finance draft as edited on screen (all text while typing). */
export interface SchemeFinanceForm {
  schemeId: string;
  budget: string;
  batchSize: string;
  residentialCategories: string;
  effectiveFrom: string;
  orderRef: string;
  remark: string;
}

export function newSchemeForm(today: string): SchemeFinanceForm {
  return { schemeId: '', budget: '', batchSize: '30', residentialCategories: 'X, Y, Z', effectiveFrom: today, orderRef: '', remark: '' };
}

export function toSchemeForm(r: SchemeFinance): SchemeFinanceForm {
  return {
    schemeId: String(r.schemeId), budget: String(r.budget), batchSize: String(r.batchSize), residentialCategories: r.residentialCategories.join(', '),
    effectiveFrom: r.effectiveFrom, orderRef: r.orderRef ?? '', remark: r.remark ?? ''
  };
}

/** What must be fixed before saving; empty = can be saved. */
export function schemeFormErrors(f: SchemeFinanceForm, creating: boolean): string[] {
  const errors: string[] = [];
  if (creating && !f.schemeId) errors.push('Choose the scheme.');
  const budget = num(f.budget);
  if (budget === null || budget < 0) errors.push('Enter the budget (0 or more).');
  const size = num(f.batchSize);
  if (size === null || !Number.isInteger(size) || size < 1 || size > 100) errors.push('Trainees per batch must be a whole number from 1 to 100.');
  if (!f.residentialCategories.split(',').some(c => c.trim())) errors.push('Give at least one residential category, e.g. X, Y, Z.');
  if (!f.effectiveFrom) errors.push('Choose the effective date.');
  return errors;
}

export function toSchemeRequest(f: SchemeFinanceForm, creating: boolean): SchemeFinanceRequest {
  return {
    ...(creating ? { schemeId: num(f.schemeId) } : {}),
    budget: num(f.budget), batchSize: num(f.batchSize), residentialCategories: f.residentialCategories, effectiveFrom: text(f.effectiveFrom),
    orderRef: text(f.orderRef), remark: text(f.remark)
  };
}

// ------------------------------------------------------------------ Course Finance

/** A Course Finance draft as edited on screen: C, H and the modes priced (the days are in Course Master). */
export interface CourseFinanceForm {
  schemeId: string;
  courseId: string;
  allowNonResidential: boolean;
  allowResidential: boolean;
  classFeeC: string;
  /** H per residential category of the scheme ("" = none). */
  hostels: { residentialCategory: string; hostelFeeH: string }[];
  effectiveFrom: string;
  orderRef: string;
  remark: string;
}

export function newCourseForm(today: string, categories: string[]): CourseFinanceForm {
  return {
    schemeId: '', courseId: '', allowNonResidential: true, allowResidential: false, classFeeC: '',
    hostels: categories.map(c => ({ residentialCategory: c, hostelFeeH: '' })), effectiveFrom: today, orderRef: '', remark: ''
  };
}

export function toCourseForm(r: CourseFinance, categories: string[]): CourseFinanceForm {
  const all = [...new Set([...categories, ...r.hostels.map(h => h.residentialCategory)])];
  return {
    schemeId: String(r.schemeId), courseId: String(r.courseId), allowNonResidential: r.allowNonResidential, allowResidential: r.allowResidential,
    classFeeC: String(r.classFeeC),
    hostels: all.map(c => ({ residentialCategory: c, hostelFeeH: String(r.hostels.find(h => h.residentialCategory === c)?.hostelFeeH ?? '') })),
    effectiveFrom: r.effectiveFrom, orderRef: r.orderRef ?? '', remark: r.remark ?? ''
  };
}

export function courseFormErrors(f: CourseFinanceForm, creating: boolean): string[] {
  const errors: string[] = [];
  if (creating && !f.schemeId) errors.push('Choose the scheme.');
  if (creating && !f.courseId) errors.push('Choose the course.');
  if (!f.allowNonResidential && !f.allowResidential) errors.push('Allow non-residential, residential or both.');
  const c = num(f.classFeeC);
  if (c === null || c < 0) errors.push('Enter the class fee C.');
  if (f.allowResidential && !f.hostels.some(h => (num(h.hostelFeeH) ?? 0) > 0)) errors.push('Enter the hostel fee H of at least one residential category.');
  if (!f.effectiveFrom) errors.push('Choose the effective date.');
  return errors;
}

export function toCourseRequest(f: CourseFinanceForm, creating: boolean): CourseFinanceRequest {
  return {
    ...(creating ? { schemeId: num(f.schemeId), courseId: num(f.courseId) } : {}),
    allowNonResidential: f.allowNonResidential, allowResidential: f.allowResidential, classFeeC: num(f.classFeeC),
    hostels: f.allowResidential ? f.hostels.filter(h => (num(h.hostelFeeH) ?? 0) > 0).map(h => ({ residentialCategory: h.residentialCategory, hostelFeeH: num(h.hostelFeeH) })) : [],
    effectiveFrom: text(f.effectiveFrom), orderRef: text(f.orderRef), remark: text(f.remark)
  };
}

/** T = C + H and cost per batch = T x batch size, as the form is being filled (the server works out the saved values). */
export function coursePreview(f: CourseFinanceForm, batchSize: number): { mode: string; t: number; batch: number }[] {
  const c = num(f.classFeeC) ?? 0;
  const rows: { mode: string; t: number; batch: number }[] = [];
  if (f.allowNonResidential) rows.push({ mode: 'NR', t: c, batch: c * batchSize });
  if (f.allowResidential)
    for (const h of f.hostels) {
      const fee = num(h.hostelFeeH) ?? 0;
      if (fee > 0) rows.push({ mode: `R - ${h.residentialCategory}`, t: c + fee, batch: (c + fee) * batchSize });
    }
  return rows;
}
