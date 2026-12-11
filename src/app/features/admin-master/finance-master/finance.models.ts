import type { ApiAction } from '../../../core/http/api-actions';

/** Backend Features/Finance. Every finance record is versioned: Draft -> Approved -> Superseded (by a revision). */
export type FinanceStatus = 'Draft' | 'Approved' | 'Superseded';

export type FinanceTypeCode = 'scheme' | 'course';

/** Actions the signed-in role may take on a record now (`ifMatch` = the record's concurrency stamp). */
export type FinanceActions = Partial<Record<'view' | 'history' | 'edit' | 'delete' | 'approve' | 'revise', ApiAction & { ifMatch?: string | null }>>;

export interface FinanceType {
  code: FinanceTypeCode;
  label: string;
  description: string;
  order: number;
  actions: Partial<Record<'list' | 'form' | 'add', ApiAction>>;
}

/** The scheme's budget account. Available = Allotted - Reserved - Used. Never shown to companies. */
export interface FinanceAccount {
  allotted: number;
  reserved: number;
  used: number;
  available: number;
}

interface FinanceRecord {
  id: number;
  version: number;
  versionLabel: string;
  /** Set by the system: the approval day; effectiveTo once a revision supersedes it. */
  effectiveFrom: string;
  effectiveTo: string | null;
  status: FinanceStatus;
  remark: string | null;
  preparedBy: string;
  approvedBy: string | null;
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string | null;
  isActive: boolean;
  /** A revision waiting for approval, shown on the row of the version in force. */
  pendingRevisionId: number | null;
  /** What stops a draft from being approved. */
  blockers: string[];
  concurrencyStamp: string;
  actions: FinanceActions;
}

/** The scheme's training budget (signed IPAs are deducted from it) and a remark. */
export interface SchemeFinance extends FinanceRecord {
  schemeId: number;
  schemeName: string;
  /** The Ref No. of the first EOI published while this version was in force (set at publish). */
  eoiRefNo: string | null;
  budget: number;
  account: FinanceAccount | null;
}

export interface HostelFee {
  residentialCategory: string;
  hostelFeeH: number;
  costPerTrainee: number;
  costPerBatch: number;
}

/**
 * The fee of one course, entered or revised at any time. An EOI takes the version in force when it is published (or, for
 * a course priced later, when an IPA of the EOI first uses it) and keeps it: carriedTo lists those EOIs' Ref Nos.
 */
export interface CourseFinance extends FinanceRecord {
  carriedTo: string[];
  courseId: number;
  courseCode: string;
  courseName: string;
  sectorName: string | null;
  courseCategory: string | null;
  totalHours: number;
  ojtHours: number | null;
  hoursLabel: string;
  allowNonResidential: boolean;
  /** The course's days, from Course Master (shown here; the IPA reads them there). */
  daysNonResidential: number | null;
  allowResidential: boolean;
  daysResidential: number | null;
  classFeeC: number;
  hostels: HostelFee[];
  costPerTraineeNr: number | null;
  costPerBatchNr: number | null;
  /** Trainees per batch of this course (an IPA splits a target into batches of this size). */
  batchSize: number;
}

export interface FinanceFilterOption {
  value: string;
  label: string;
  /** A course option's sector id (Course Master). */
  parent?: string | null;
}

export interface FinanceFilter {
  key: string;
  type: 'text' | 'select';
  label: string;
  options: FinanceFilterOption[] | null;
}

export interface FinanceList<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
  availableFilters: FinanceFilter[];
  actions: Partial<Record<'add' | 'form', ApiAction>>;
}

export interface FinanceEntry {
  id: number;
  kind: 'Allot' | 'Reserve' | 'Use' | 'Release';
  amount: number;
  availableAfter: number;
  sourceType: string;
  sourceId: number;
  reason: string | null;
  by: string;
  at: string;
}

export interface FinanceHistory<T> {
  versions: T[];
  account: FinanceAccount | null;
  entries: FinanceEntry[];
}

/**
 * The fields of a draft form (GET .../form): label, hint, limits and options; a group field has its own items. Type
 * `info` is read-only text in `hint` (the chosen course as Course Master holds it); `readOnly` fields cannot be changed
 * now (the hint says why).
 */
export interface FinanceFormField {
  key: string;
  label: string;
  type: string;
  required?: boolean;
  min?: number | null;
  max?: number | null;
  placeholder?: string | null;
  options?: FinanceFilterOption[] | null;
  hint?: string | null;
  items?: FinanceFormField[] | null;
  readOnly?: boolean;
}

export interface FinanceForm {
  title: string;
  fields: FinanceFormField[];
}

/** The scheme's budget and a remark. Effective dates (approval) and the EOI Ref No. (EOI publish) are set by the system. */
export interface SchemeFinanceRequest {
  schemeId?: number | null;
  budget: number | null;
  remark: string | null;
}

/**
 * The fee of a course: trainees per batch, the modes priced, C and H per residential category. The
 * days of each mode are in Course Master.
 */
export interface CourseFinanceRequest {
  courseId?: number | null;
  batchSize: number | null;
  allowNonResidential: boolean;
  allowResidential: boolean;
  classFeeC: number | null;
  hostels: { residentialCategory: string; hostelFeeH: number | null }[];
  remark: string | null;
}
