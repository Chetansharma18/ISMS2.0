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
  schemeId: number;
  schemeName: string;
  version: number;
  versionLabel: string;
  effectiveFrom: string;
  effectiveTo: string | null;
  status: FinanceStatus;
  orderRef: string | null;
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

export interface SchemeFinance extends FinanceRecord {
  budget: number;
  batchSize: number;
  residentialCategories: string[];
  account: FinanceAccount | null;
}

export interface HostelFee {
  residentialCategory: string;
  hostelFeeH: number;
  costPerTrainee: number;
  costPerBatch: number;
}

export interface CourseFinance extends FinanceRecord {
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
  batchSize: number;
}

export interface FinanceFilterOption {
  value: string;
  label: string;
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

/** The fields of a draft form (GET .../form): options of the selects; a group field has its own items. */
export interface FinanceFormField {
  key: string;
  label: string;
  type: string;
  required?: boolean;
  options?: FinanceFilterOption[] | null;
  hint?: string | null;
  items?: FinanceFormField[] | null;
}

export interface FinanceForm {
  title: string;
  fields: FinanceFormField[];
}

export interface SchemeFinanceRequest {
  schemeId?: number | null;
  budget: number | null;
  batchSize: number | null;
  residentialCategories: string;
  effectiveFrom: string | null;
  orderRef: string | null;
  remark: string | null;
}

/** C, H and the modes priced. The days of each mode are in Course Master. */
export interface CourseFinanceRequest {
  schemeId?: number | null;
  courseId?: number | null;
  allowNonResidential: boolean;
  allowResidential: boolean;
  classFeeC: number | null;
  hostels: { residentialCategory: string; hostelFeeH: number | null }[];
  effectiveFrom: string | null;
  orderRef: string | null;
  remark: string | null;
}
