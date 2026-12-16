import type { BadgeVariant } from '../../shared/components/table/table.types';
import type { ApiLinks, FormField } from '../orders/order-api';

/*
 * Finance Master (backend Features/Finance, /api/finance): Scheme Finance and Course Finance are versioned records
 * (Draft -> Approved -> Superseded). Lists send one row per scheme / course (the version in force, else the draft),
 * `availableFilters` and `actions`; every row sends the actions the caller may take now (edit / delete / approve with
 * If-Match, revise, history, pending = the revision draft waiting for approval).
 */

export type FinanceType = 'scheme' | 'course';
export type FinanceTab = 'schemes' | 'courses' | 'approvals';

export const FINANCE_TABLES: Record<FinanceTab, string> = {
  schemes: 'FinanceSchemes',
  courses: 'FinanceCourses',
  approvals: 'FinanceApprove'
};

export const FINANCE_TAB_LABELS: Record<FinanceTab, string> = {
  schemes: 'Scheme Finance',
  courses: 'Course Finance',
  approvals: 'Course Approvals'
};

export interface FinanceAccount {
  allotted: number;
  reserved: number;
  used: number;
  available: number;
}

/** Fields both types share. */
export interface FinanceRecordBase {
  id: number;
  version: number;
  versionLabel: string;
  effectiveFrom: string;
  effectiveTo?: string | null;
  status: string;
  remark?: string | null;
  preparedBy: string;
  approvedBy?: string | null;
  approvedAt?: string | null;
  createdAt: string;
  updatedAt?: string | null;
  /** Course Finance only (Scheme Finance has no draft or approval). */
  pendingRevisionId?: number | null;
  blockers?: string[];
  concurrencyStamp: string;
  actions: ApiLinks;
  /** Row number on screen (not from the backend). */
  sNo?: number;
}

/**
 * Scheme Finance: in force once saved (status Current); an edit saves the next version and the earlier one stays in
 * the history (status Previous). Actions: view, history, edit (current version only).
 */
export interface SchemeFinance extends FinanceRecordBase {
  schemeId: number;
  schemeName: string;
  budget: number;
  emdAmount: number;
  processFee: number;
  eoiRefNo?: string | null;
  account?: FinanceAccount | null;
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
  carriedTo: string[];
}

export type FinanceRecord = SchemeFinance | CourseFinance;

/** One draft of GET /finance/approvals. */
export interface FinanceApproval {
  type: FinanceType;
  typeLabel: string;
  id: number;
  name: string;
  code?: string | null;
  version: number;
  versionLabel: string;
  isRevision: boolean;
  summary: string;
  preparedBy: string;
  changedAt: string;
  blockers: string[];
  selfPrepared: boolean;
  concurrencyStamp: string;
  actions: ApiLinks;
  sNo?: number;
}

export interface FinanceEntry {
  id: number;
  kind: string;
  amount: number;
  availableAfter: number;
  sourceType: string;
  sourceId: number;
  reason?: string | null;
  by: string;
  at: string;
}

export interface FinanceHistory<T extends FinanceRecord = FinanceRecord> {
  versions: T[];
  account?: FinanceAccount | null;
  entries: FinanceEntry[];
}

export function typeOfTab(tab: FinanceTab): FinanceType | null {
  return tab === 'schemes' ? 'scheme' : tab === 'courses' ? 'course' : null;
}

export function isScheme(record: FinanceRecord): record is SchemeFinance {
  return 'schemeId' in record;
}

/** The scheme (or course) a record belongs to: one list row per key. */
export function keyOf(record: FinanceRecord): number {
  return isScheme(record) ? record.schemeId : record.courseId;
}

export function nameOf(record: FinanceRecord): string {
  return isScheme(record) ? record.schemeName : `${record.courseName} (${record.courseCode})`;
}

export function statusBadge(status: string): BadgeVariant {
  switch (status) {
    case 'Approved':
    case 'Current':
      return 'success';
    case 'Draft':
      return 'warning';
    case 'Superseded':
    case 'Previous':
      return 'neutral';
    default:
      return 'info';
  }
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

/**
 * The list after a save: the saved record takes the row of its scheme / course (the backend sends one row per key),
 * a new key goes on top (the list is newest first).
 */
export function upsertRow<T extends FinanceRecord>(rows: T[], saved: T): T[] {
  const key = keyOf(saved);
  const index = rows.findIndex(r => keyOf(r) === key);
  if (index < 0) return [saved, ...rows];
  return rows.map((r, i) => (i === index ? saved : r));
}

export function removeRow<T extends FinanceRecord>(rows: T[], record: FinanceRecord): T[] {
  const key = keyOf(record);
  return rows.filter(r => keyOf(r) !== key);
}

/** The form values of a saved draft (edit), in the shape of the backend form fields. */
export function valuesOf(record: FinanceRecord): Record<string, unknown> {
  if (isScheme(record)) {
    return {
      schemeId: String(record.schemeId), budget: record.budget, emdAmount: record.emdAmount ?? 0, processFee: record.processFee ?? 0,
      remark: record.remark ?? ''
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
    ? { schemeId: '', budget: null, emdAmount: null, processFee: null, remark: '' }
    : { sectorId: '', courseId: '', batchSize: 30, allowNonResidential: true, allowResidential: false, classFeeC: null, hostels: [], remark: '' };
}

const num = (v: unknown): number | null => (v === null || v === undefined || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const id = (v: unknown): number | null => {
  const n = num(v);
  return n !== null && n > 0 ? n : null;
};

/**
 * The POST / PUT body. The scheme / course is sent on create only (a saved draft keeps it). Hostel fees go only with
 * residential pricing; incomplete rows are left out.
 */
export function requestOf(type: FinanceType, values: Record<string, unknown>, editing: boolean): Record<string, unknown> {
  const remark = String(values['remark'] ?? '').trim();
  if (type === 'scheme') {
    return {
      ...(editing ? {} : { schemeId: id(values['schemeId']) }),
      budget: num(values['budget']),
      emdAmount: num(values['emdAmount']),
      processFee: num(values['processFee']),
      remark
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
    remark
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
 * The fields as the dialog shows them. Edit: the scheme / course cannot change (and the sector filter is not needed).
 * Course add: the course list is narrowed to the chosen sector (each option's `parent` is its sector id); hostel fees
 * only show with residential pricing.
 */
export function shownFields(type: FinanceType, fields: FormField[], values: Record<string, unknown>, editing: boolean): FormField[] {
  const sector = String(values['sectorId'] ?? '');
  return fields
    .filter(f => !(editing && f.key === 'sectorId'))
    .filter(f => !(type === 'course' && f.key === 'hostels' && !values['allowResidential']))
    .map(f => {
      if (editing && (f.key === 'schemeId' || f.key === 'courseId')) return { ...f, readOnly: true };
      if (type === 'course' && f.key === 'courseId' && sector && f.options) {
        return { ...f, options: f.options.filter(o => !o.parent || o.parent === sector || o.value === String(values['courseId'] ?? '')) };
      }
      return f;
    });
}

/**
 * Edit: the form's scheme list offers only schemes without a Scheme Finance, so the draft's own scheme is added for
 * the (read-only) select to show it. The course form already includes the course it was asked for.
 */
export function withOwnOption(fields: FormField[], record: FinanceRecord | null): FormField[] {
  if (!record) return fields;
  const key = isScheme(record) ? 'schemeId' : 'courseId';
  const value = String(keyOf(record));
  const label = isScheme(record) ? record.schemeName : `${record.courseName} (${record.courseCode})`;
  return fields.map(f =>
    f.key === key && !(f.options ?? []).some(o => String(o.value) === value) ? { ...f, options: [{ value, label }, ...(f.options ?? [])] } : f
  );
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

/** "14 Dec 2026 to 20 Dec 2026"; a course draft is in force from its approval. */
export function inForceText(record: FinanceRecord): string {
  if (record.status === 'Draft') return 'From approval';
  return `${dateText(record.effectiveFrom)}${record.effectiveTo ? ' to ' + dateText(record.effectiveTo) : ''}`;
}

/** Label / value pairs of a record for the view dialog. */
export function detailsOf(record: FinanceRecord): { label: string; value: string }[] {
  const common = [
    { label: 'Version', value: `${record.versionLabel} · ${record.status}` },
    { label: 'In Force', value: inForceText(record) },
    { label: 'Prepared By', value: record.preparedBy || '-' },
    { label: 'Approved By', value: record.approvedBy ? `${record.approvedBy} · ${dateText(record.approvedAt)}` : '-' }
  ];
  if (isScheme(record)) {
    const a = record.account;
    return [
      { label: 'Scheme', value: record.schemeName },
      { label: 'Budget', value: rupees(record.budget) },
      { label: 'EMD Amount', value: rupees(record.emdAmount) },
      { label: 'Processing Fee', value: rupees(record.processFee) },
      { label: 'Reserved / Used', value: a ? `${rupees(a.reserved)} / ${rupees(a.used)}` : '-' },
      { label: 'Available', value: a ? rupees(a.available) : '-' },
      { label: 'EOI Ref No.', value: record.eoiRefNo || '-' },
      { label: 'Version', value: `${record.versionLabel} · ${record.status}` },
      { label: 'In Force', value: inForceText(record) },
      { label: 'Saved By', value: `${record.preparedBy || '-'} · ${dateText(record.createdAt)}` },
      { label: 'Remark', value: record.remark || '-' }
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
    { label: 'Carried to EOIs', value: record.carriedTo.join(', ') || '-' },
    ...common,
    { label: 'Remark', value: record.remark || '-' }
  ];
}
