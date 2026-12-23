import type { ApiLinks, FormField } from '../orders/order-api';
import { replaceEmdLabel } from '../../shared/utils/field-label.util';

/*
 * Finance Master (backend Features/Finance, /api/finance): plain save and edit, no draft or approval.
 * - Scheme Finance: one row per scheme and financial year (EMD, processing fee, budget, what IPAs used, remaining).
 * - Course Finance: one row per course (batch size, class fee C, hostel fee H).
 * Lists send `availableFilters` and `actions`; every row sends the actions the caller may take (view, edit with If-Match).
 * Permissions: tables FinanceSchemes / FinanceCourses, GET view, POST add, PUT edit.
 */

export type FinanceType = 'scheme' | 'course';
export type FinanceTab = 'schemes' | 'courses';

export const FINANCE_TABLES: Record<FinanceTab, string> = {
  schemes: 'FinanceSchemes',
  courses: 'FinanceCourses'
};

export const FINANCE_TAB_LABELS: Record<FinanceTab, string> = {
  schemes: 'Scheme Finance',
  courses: 'Course Finance'
};

interface FinanceRecordBase {
  id: number;
  createdBy: string;
  createdAt: string;
  lastModifiedBy?: string | null;
  updatedAt?: string | null;
  concurrencyStamp: string;
  actions: ApiLinks;
  /** Row number on screen (not from the backend). */
  sNo?: number;
}

export interface SchemeFinance extends FinanceRecordBase {
  schemeId: number;
  schemeName: string;
  financialYear: string;
  budget: number;
  emdAmount: number;
  processFee: number;
  /** What the year's signed IPAs reserved plus what published ones used. */
  usedByIpas: number;
  remainingBudget: number;
}

export interface HostelFee {
  residentialCategory: string;
  hostelFeeH: number;
  costPerTrainee: number;
  costPerBatch: number;
}

export interface CourseFinance extends FinanceRecordBase {
  courseId: number;
  courseCode: string;
  courseName: string;
  sectorName?: string | null;
  courseCategory?: string | null;
  hoursLabel: string;
  allowNonResidential: boolean;
  daysNonResidential?: number | null;
  allowResidential: boolean;
  daysResidential?: number | null;
  classFeeC: number;
  hostels: HostelFee[];
  costPerTraineeNr?: number | null;
  costPerBatchNr?: number | null;
  batchSize: number;
  remark?: string | null;
  /** What stops an IPA from using the fee (shown, not blocking the list). */
  blockers?: string[];
}

export type FinanceRecord = SchemeFinance | CourseFinance;

export function typeOfTab(tab: FinanceTab): FinanceType {
  return tab === 'schemes' ? 'scheme' : 'course';
}

export function isScheme(record: FinanceRecord): record is SchemeFinance {
  return 'schemeId' in record;
}

export function nameOf(record: FinanceRecord): string {
  return isScheme(record) ? `${record.schemeName} (${record.financialYear})` : `${record.courseName} (${record.courseCode})`;
}

/** Query of a list call: paging plus the non-empty filter values. */
export function listParams(page: number, pageSize: number, filters: Record<string, string>): Record<string, string | number> {
  const params: Record<string, string | number> = { page, pageSize };
  for (const [key, value] of Object.entries(filters)) {
    const v = String(value ?? '').trim();
    if (v) params[key] = v;
  }
  return params;
}

/** Numbers the rows from the page's first position. */
export function numbered<T extends { sNo?: number }>(rows: T[], page: number, pageSize: number): T[] {
  const start = (page - 1) * pageSize;
  return rows.map((r, i) => ({ ...r, sNo: start + i + 1 }));
}

/** The list after a save: the saved record replaces its row (same id), a new one goes on top. */
export function upsertRow<T extends FinanceRecord>(rows: T[], saved: T): T[] {
  const index = rows.findIndex(r => r.id === saved.id);
  if (index < 0) return [saved, ...rows];
  return rows.map((r, i) => (i === index ? saved : r));
}

/** The form values of a saved record (edit), in the shape of the backend form fields. */
export function valuesOf(record: FinanceRecord): Record<string, unknown> {
  if (isScheme(record)) {
    return {
      financialYear: record.financialYear, schemeId: String(record.schemeId),
      emdAmount: record.emdAmount, processFee: record.processFee, budget: record.budget
    };
  }
  return {
    courseId: String(record.courseId),
    batchSize: record.batchSize,
    allowNonResidential: record.allowNonResidential,
    allowResidential: record.allowResidential,
    classFeeC: record.classFeeC,
    hostels: record.hostels.map(h => ({ residentialCategory: h.residentialCategory, hostelFeeH: h.hostelFeeH })),
    remark: record.remark ?? ''
  };
}

export function defaultValues(type: FinanceType): Record<string, unknown> {
  return type === 'scheme'
    ? { financialYear: '', schemeId: '', emdAmount: null, processFee: null, budget: null }
    : { sectorId: '', courseId: '', batchSize: 30, allowNonResidential: true, allowResidential: false, classFeeC: null, hostels: [], remark: '' };
}

const num = (v: unknown): number | null => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const id = (v: unknown): number | null => {
  const n = num(v);
  return n !== null && n > 0 ? n : null;
};

/**
 * The POST / PUT body. The financial year and scheme (or the course) are sent on create only. Hostel fees go only with
 * residential pricing; incomplete rows are left out.
 */
export function requestOf(type: FinanceType, values: Record<string, unknown>, editing: boolean): Record<string, unknown> {
  if (type === 'scheme') {
    return {
      ...(editing ? {} : { financialYear: String(values['financialYear'] ?? '').trim() || null, schemeId: id(values['schemeId']) }),
      emdAmount: num(values['emdAmount']),
      processFee: num(values['processFee']),
      budget: num(values['budget'])
    };
  }
  const residential = !!values['allowResidential'];
  const hostels = residential && Array.isArray(values['hostels'])
    ? (values['hostels'] as Record<string, unknown>[])
        .map(h => ({ residentialCategory: String(h?.['residentialCategory'] ?? '').trim(), hostelFeeH: num(h?.['hostelFeeH']) }))
        .filter(h => h.residentialCategory && h.hostelFeeH !== null)
    : [];
  return {
    ...(editing ? {} : { courseId: id(values['courseId']) }),
    batchSize: num(values['batchSize']),
    allowNonResidential: !!values['allowNonResidential'],
    allowResidential: residential,
    classFeeC: num(values['classFeeC']),
    hostels,
    remark: String(values['remark'] ?? '').trim()
  };
}

/** What is missing before a save (the backend checks again). */
export function missingOf(fields: FormField[], values: Record<string, unknown>): string[] {
  const missing: string[] = [];
  for (const f of fields) {
    if (!f.required || f.readOnly || f.type === 'info' || f.type === 'group') continue;
    const v = values[f.key];
    if (v === null || v === undefined || String(v).trim() === '') missing.push(f.label);
  }
  return missing;
}

/**
 * The fields as the dialog shows them. Edit: the financial year, scheme and course cannot change (and the sector filter
 * is not needed). Course add: the course list is narrowed to the chosen sector (each option's `parent` is its sector
 * id); hostel fees only show with residential pricing.
 */
export function shownFields(type: FinanceType, fields: FormField[], values: Record<string, unknown>, editing: boolean): FormField[] {
  const sector = String(values['sectorId'] ?? '');
  return fields
    .filter(f => !(editing && f.key === 'sectorId'))
    .filter(f => !(type === 'course' && f.key === 'hostels' && !values['allowResidential']))
    .map(f => {
      const normalized = { ...f, label: replaceEmdLabel(f.label) };
      if (editing && (normalized.key === 'schemeId' || normalized.key === 'courseId' || normalized.key === 'financialYear')) return { ...normalized, readOnly: true };
      if (type === 'course' && normalized.key === 'courseId' && sector && normalized.options) {
        return { ...normalized, options: normalized.options.filter(o => !o.parent || o.parent === sector || o.value === String(values['courseId'] ?? '')) };
      }
      return normalized;
    });
}

/**
 * Edit: the form's lists may not hold the record's own scheme, year or course (an inactive scheme, an older year), so
 * they are added for the (read-only) select to show them.
 */
export function withOwnOption(fields: FormField[], record: FinanceRecord | null): FormField[] {
  if (!record) return fields;
  const own: Record<string, { value: string; label: string }> = isScheme(record)
    ? {
        schemeId: { value: String(record.schemeId), label: record.schemeName },
        financialYear: { value: record.financialYear, label: record.financialYear }
      }
    : { courseId: { value: String(record.courseId), label: `${record.courseName} (${record.courseCode})` } };
  return fields.map(f => {
    const o = own[f.key];
    return o && !(f.options ?? []).some(x => String(x.value) === o.value) ? { ...f, options: [o, ...(f.options ?? [])] } : f;
  });
}

/** A mode the course cannot be priced for (Course Master has no days) is switched off. */
export function clearReadOnlyModes(fields: FormField[], values: Record<string, unknown>): Record<string, unknown> {
  let next = values;
  for (const key of ['allowNonResidential', 'allowResidential']) {
    const f = fields.find(x => x.key === key);
    if (f?.readOnly && next[key]) next = { ...next, [key]: false };
  }
  return next;
}

/** "Rs 1,23,456". */
export function rupees(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(Number(value))) return '-';
  return `Rs ${Number(value).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
}

/** "14 Dec 2026" for ISO dates and timestamps. */
export function dateText(value: string | null | undefined): string {
  if (!value) return '-';
  const d = new Date(value.length === 10 ? `${value}T00:00:00` : value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

/** Label / value pairs of a record for the view dialog. */
export function detailsOf(record: FinanceRecord): { label: string; value: string }[] {
  const saved = [
    { label: 'Added By', value: `${record.createdBy || '-'} · ${dateText(record.createdAt)}` },
    { label: 'Last Edited', value: record.updatedAt ? `${record.lastModifiedBy || '-'} · ${dateText(record.updatedAt)}` : '-' }
  ];
  if (isScheme(record)) {
    return [
      { label: 'Financial Year', value: record.financialYear },
      { label: 'Scheme', value: record.schemeName },
      { label: 'Bid Security', value: rupees(record.emdAmount) },
      { label: 'Processing Fee', value: rupees(record.processFee) },
      { label: 'Budget', value: rupees(record.budget) },
      { label: 'Used by IPAs', value: rupees(record.usedByIpas) },
      { label: 'Remaining Budget', value: rupees(record.remainingBudget) },
      ...saved
    ];
  }
  const modes = [
    record.allowNonResidential ? `NR${record.daysNonResidential ? ` (${record.daysNonResidential} days)` : ''}` : null,
    record.allowResidential ? `R${record.daysResidential ? ` (${record.daysResidential} days)` : ''}` : null
  ].filter(Boolean);
  return [
    { label: 'Course', value: `${record.courseName} (${record.courseCode})` },
    { label: 'Sector / Category', value: `${record.sectorName || '-'} / ${record.courseCategory || '-'}` },
    { label: 'Hours', value: record.hoursLabel || '-' },
    { label: 'Trainees per Batch', value: String(record.batchSize) },
    { label: 'Modes', value: modes.join(', ') || '-' },
    { label: 'Class Fee C', value: rupees(record.classFeeC) },
    { label: 'NR per Trainee / Batch', value: record.costPerTraineeNr != null ? `${rupees(record.costPerTraineeNr)} / ${rupees(record.costPerBatchNr)}` : '-' },
    {
      label: 'Hostel Fee H',
      value: record.hostels.length
        ? record.hostels.map(h => `R.Cat ${h.residentialCategory}: H ${rupees(h.hostelFeeH)}, T ${rupees(h.costPerTrainee)}`).join('; ')
        : '-'
    },
    ...saved,
    { label: 'Remark', value: record.remark || '-' }
  ];
}
