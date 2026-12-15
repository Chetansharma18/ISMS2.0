import type { ApiLinks } from '../../orders/order-api';
import type { BadgeVariant } from '../../../shared/components/table/table.types';

/*
 * The SDC module's API (backend Features/Sdc, SdcDtos.cs):
 * - company:        /api/my/sdc (slots of its published IPAs, the SDC form, files, submit)
 * - department:     /api/sdc (EOIs, SDC responses, remarks, inspection assignment, approve / return / reject)
 * - field officer:  /api/sdc/inspections (assigned rounds, the inspection form, files, submit)
 * The forms are Form Manager forms ("sdc-registration", "sdc-inspection"); every field comes from the backend.
 */

export interface SdcFieldOption {
  label: string;
  value: string;
}

export interface SdcFieldRule {
  minLength?: number | null;
  maxLength?: number | null;
  minValue?: number | null;
  maxValue?: number | null;
  regexPattern?: string | null;
  customErrorMessage?: string | null;
  allowedExtensions?: string | null;
  maxFileSizeMb?: number | null;
}

/** One field of a Form Manager form (FormFieldDefinition). */
export interface SdcField {
  fieldKey: string;
  label: string;
  /** text, number, textarea, select, multiselect, checkbox, radio, date, file, email, phone, photo, gps, master-select, heading */
  fieldType: string;
  placeholder?: string | null;
  tooltip?: string | null;
  isRequired?: boolean;
  displayOrder?: number;
  colSpan?: number;
  sectionName?: string | null;
  options?: SdcFieldOption[] | null;
  validation?: SdcFieldRule | null;
  visibilityCondition?: string | null;
  readOnly?: boolean;
  minFiles?: number | null;
  maxFiles?: number | null;
  minDate?: string | null;
  maxDate?: string | null;
}

export interface SdcForm {
  formId: number;
  formKey: string;
  version: number;
  title: string;
  description?: string | null;
  fields: SdcField[];
}

export interface SdcFile {
  id: number;
  fieldKey: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  url: string;
}

export type SdcValues = Record<string, unknown>;
/** Field key -> its files; a field without files may be missing. */
export type SdcFiles = Record<string, SdcFile[] | undefined>;

export interface SdcAnswers {
  form: SdcForm;
  values: SdcValues;
  display: Record<string, string>;
  files: SdcFiles;
}

export interface SdcFieldError {
  fieldKey: string;
  label: string;
  message: string;
  rule: string;
}

export interface SdcCourse {
  ipaLineId: number;
  courseName?: string | null;
  courseCode?: string | null;
  hoursLabel?: string | null;
  residential?: string | null;
  residentialCategory?: string | null;
  traineesPerBatch: number;
  cycles: number;
  target: number;
  costPerBatch: number;
}

/** The read-only block above the SDC form: the published IPA and its slot. */
export interface SdcIpaBlock {
  ipaId: number;
  ipaNo: string;
  seqLabel: string;
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  schemeCategory?: string | null;
  financialYear: string;
  sanctionOrderNo: string;
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  districtId: number;
  districtName: string;
  sectorId: number;
  sectorName: string;
  trainingTarget: number;
  hasResidential: boolean;
  courses: SdcCourse[];
}

// ------------------------------------------------------------------ company

export interface SdcSlotHistory {
  sdcId: number;
  sdcCode?: string | null;
  status: string;
}

export interface SdcSlot {
  ipaId: number;
  districtId: number;
  districtName: string;
  sectorId: number;
  sectorName: string;
  trainingTarget: number;
  hasResidential: boolean;
  courses: SdcCourse[];
  sdcId?: number | null;
  sdcCode?: string | null;
  sdcStatus?: string | null;
  canRegister: boolean;
  earlier: SdcSlotHistory[];
  /** register (GET the empty form), view, form */
  actions: ApiLinks;
}

export interface SdcSlotIpa {
  ipaId: number;
  ipaNo: string;
  seqLabel: string;
  publishedAt?: string | null;
  totalTarget: number;
  slots: SdcSlot[];
}

export interface SdcSlotEoi {
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  withdrawn: boolean;
  ipas: SdcSlotIpa[];
}

/** GET /api/my/sdc/form: what the SDC form screen renders. Blockers: what still stops a submit. */
export interface SdcEditForm {
  sdcId?: number | null;
  sdcCode?: string | null;
  status: string;
  ipa: SdcIpaBlock;
  form: SdcForm;
  values: SdcValues;
  files: SdcFiles;
  blockers: SdcFieldError[];
  decisionRemark?: string | null;
  concurrencyStamp?: string | null;
  /** create | save, submit, delete, upload, view */
  actions: ApiLinks;
}

// ------------------------------------------------------------------ department

export interface SdcSubmissionRef {
  submitNo: number;
  submittedAt: string;
  submittedBy: string;
  formVersion: number;
  url: string;
}

export interface SdcSubmission {
  submitNo: number;
  submittedAt: string;
  submittedBy: string;
  answersSha256: string;
  answers: SdcAnswers;
}

export interface SdcRound {
  id: number;
  round: number;
  status: string;
  officerSsoId: string;
  officerName: string;
  assignedByName: string;
  assignedAt: string;
  dueDate: string;
  overdue: boolean;
  instructions?: string | null;
  endReason?: string | null;
  endedAt?: string | null;
  submittedAt?: string | null;
  visitDate?: string | null;
  recommendation?: string | null;
  geoDistanceMeters?: number | null;
  geoMatched?: boolean | null;
  report?: SdcAnswers | null;
}

export interface SdcRemark {
  id: number;
  text: string;
  internal: boolean;
  byName: string;
  at: string;
}

export interface SdcTimelineEvent {
  action?: string;
  fromStatus?: string | null;
  toStatus?: string | null;
  byName?: string | null;
  by?: string | null;
  at?: string;
  remark?: string | null;
}

export interface SdcDetail {
  id: number;
  sdcCode?: string | null;
  status: string;
  ipa: SdcIpaBlock;
  submitted?: SdcSubmission | null;
  history: SdcSubmissionRef[];
  rounds: SdcRound[];
  remarks: SdcRemark[];
  decisionRemark?: string | null;
  decisionByName?: string | null;
  decisionAt?: string | null;
  withdrawReason?: string | null;
  withdrawnAt?: string | null;
  concurrencyStamp: string;
  timeline: SdcTimelineEvent[];
  /** Department: remark, officers, assign, reassign, approve, return, reject. Company: form, delete. */
  actions: ApiLinks;
}

export interface SdcListItem {
  id: number;
  sdcCode?: string | null;
  centreName?: string | null;
  status: string;
  eoiId: number;
  eoiRefNo: string;
  agencyName: string;
  applicationNo: string;
  ipaNo: string;
  seqLabel: string;
  districtName: string;
  sectorName: string;
  blockName?: string | null;
  trainingTarget: number;
  seatingCapacity?: number | null;
  submittedAt?: string | null;
  officerName?: string | null;
  dueDate?: string | null;
  overdue: boolean;
  recommendation?: string | null;
  geoMatched?: boolean | null;
  columns: Record<string, string>;
  actions: ApiLinks;
}

export interface SdcEoi {
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  total: number;
  byStatus: Record<string, number>;
  toAssign: number;
  toDecide: number;
  overdueInspections: number;
  actions: ApiLinks;
}

export interface SdcOfficer {
  ssoId: string;
  name: string;
  designation?: string | null;
  roles: string[];
  openRounds: number;
  earlierRounds: number[];
}

// ------------------------------------------------------------------ field officer

export interface SdcInspectionItem {
  id: number;
  round: number;
  status: string;
  sdcId: number;
  sdcCode?: string | null;
  centreName?: string | null;
  agencyName: string;
  eoiRefNo: string;
  districtName: string;
  sectorName: string;
  dueDate: string;
  overdue: boolean;
  assignedAt: string;
  assignedByName: string;
  submittedAt?: string | null;
  actions: ApiLinks;
}

export interface SdcInspectionDetail {
  round: SdcInspectionItem;
  instructions?: string | null;
  ipa: SdcIpaBlock;
  centre?: SdcSubmission | null;
  centreLatitude?: number | null;
  centreLongitude?: number | null;
  concurrencyStamp: string;
  /** form, sheet, save, submit, upload */
  actions: ApiLinks;
}

export interface SdcInspectionForm {
  roundId: number;
  status: string;
  form: SdcForm;
  values: SdcValues;
  files: SdcFiles;
  blockers: SdcFieldError[];
  concurrencyStamp: string;
  actions: ApiLinks;
}

/** Badge colour of an SDC / inspection status (the backend names). */
export const SDC_STATUS_BADGE: Readonly<Record<string, BadgeVariant>> = {
  Draft: 'neutral',
  Submitted: 'info',
  UnderInspection: 'warning',
  InspectionSubmitted: 'info',
  Returned: 'warning',
  Approved: 'success',
  Rejected: 'danger',
  Withdrawn: 'neutral',
  Assigned: 'warning',
  InProgress: 'warning',
  Accepted: 'success',
  Closed: 'neutral',
  Cancelled: 'neutral',
  Superseded: 'neutral'
};

/** "UnderInspection" -> "Under Inspection". */
export function statusLabel(status: string | null | undefined): string {
  return (status ?? '').replace(/([a-z])([A-Z])/g, '$1 $2');
}
