/*
 * Shapes of the backend's EOI Configuration API (`/api/eoi/configurations`, Features/Eoi) and of the applicant
 * notices list (`/api/eoi/apply/notices`). Dates are ISO calendar dates (yyyy-MM-dd); fees are numbers.
 */
import type { EoiPublishedInfo } from '../tenders-page/publish-fields.util';
import type { ApiAction } from '../../../core/http/api-actions';

export interface EoiSchemeOption {
  id: number;
  schemeName: string;
  schemeCategory: string;
  eoiCategoryId: number | null;
  eoiCategory: string | null;
}

export interface EoiOption {
  id: number;
  name: string;
}

/** A Doc Master document or Annexure Master annexure. `schemeIds` empty = usable with every scheme. */
export interface EoiDocumentOption {
  id: number;
  name: string;
  category: string | null;
  isMandatory: boolean;
  schemeIds: number[];
  allowedExtensions: string[];
  maxFileSizeMb: number;
}

export interface EoiFormLimits {
  refNoMaxLength: number;
  refNoPattern: string;
  descriptionMaxLength: number;
  maxDurationYears: number;
  maxSubmissionWindowDays: number;
  maxFileBytes: number;
  attachmentExtensions: string[];
}

export interface EoiFormOptions {
  schemes: EoiSchemeOption[];
  eoiCategories: EoiOption[];
  documents: EoiDocumentOption[];
  limits: EoiFormLimits;
  annexures?: EoiDocumentOption[] | null;
  dynamicForms?: EoiOption[] | null;
  /** Active Scheme Category Master entries. */
  schemeCategories?: EoiOption[] | null;
  /** The Financial Year dropdown ("2026-27"), oldest first. */
  financialYears?: string[] | null;
  /** The EMD and processing fee of each Scheme Finance (Finance Master), per scheme and financial year. */
  schemeFinances?: EoiSchemeFinanceOption[] | null;
}

export interface EoiSchemeFinanceOption {
  schemeId: number;
  financialYear: string;
  emdAmount: number;
  processFee: number;
}

export interface EoiListItem {
  sNo: number;
  id: number;
  refNo: string;
  schemeName: string;
  schemeCategory: string;
  eoiCategory: string | null;
  publishedDate: string | null;
  closingDate: string | null;
  /** Draft | Scheduled | Open | Closed */
  status: string;
  isActive: boolean;
  isFrozen: boolean;
  isEditable: boolean;
  editDisabledReason: string | null;
  committeeCount: number;
  hasApprover: boolean;
  responseCount: number;
  createdAt: string;
  /** Create Committee is offered once the EOI has closed. */
  canCreateCommittee?: boolean;
  committeeDisabledReason?: string | null;
  /** Editing (a closed EOI) needs a corrigendum uploaded first. */
  requiresCorrigendum?: boolean;
  /** Created, published or opened in the last 7 days (the "NEW" ribbon). */
  isNew?: boolean;
  /** What the caller may do now: view, edit, committee, status (a missing one is not allowed). */
  actions?: Record<string, ApiAction> | null;
}

export interface EoiRequiredDocument {
  id: number;
  name: string;
  category: string | null;
  isMandatory: boolean;
  docMasterId: number | null;
  sortOrder: number;
  allowedExtensions: string[];
  maxFileSizeMb: number;
  annexureMasterId?: number | null;
}

export interface EoiAttachmentDto {
  id: number;
  /** Document | Corrigendum | CommitteeOrder (the committee's office order, internal) */
  kind: string;
  title: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  url: string;
}

export interface EoiUser {
  ssoid: string;
  name: string;
  designation: string | null;
  roles: string[];
}

export interface EoiDetail {
  id: number;
  refNo: string;
  schemeId: number;
  schemeName: string;
  schemeCategory: string;
  eoiCategoryId: number | null;
  eoiCategory: string | null;
  description: string | null;
  publishedDate: string | null;
  closingDate: string | null;
  durationYears: number | null;
  /** "2026-27": its Scheme Finance gives the EMD and processing fee. Null on an older EOI or an early draft. */
  financialYear?: string | null;
  emdFee: number;
  processFee: number;
  isFeeExempted: boolean;
  status: string;
  isActive: boolean;
  isFrozen: boolean;
  isEditable: boolean;
  editDisabledReason: string | null;
  responseCount: number;
  requiredDocuments: EoiRequiredDocument[];
  attachments: EoiAttachmentDto[];
  approver: EoiUser | null;
  members: EoiUser[];
  createdBy: string;
  createdAt: string;
  updatedAt: string | null;
  publishedAt: string | null;
  concurrencyStamp: string;
  dynamicFormId?: number | null;
  dynamicFormVersion?: number | null;
  publishFields?: unknown[] | null;
  uploadFields?: unknown[] | null;
  canCreateCommittee?: boolean;
  committeeDisabledReason?: string | null;
  requiresCorrigendum?: boolean;
}

export interface EoiRequiredDocumentInput {
  id?: number | null;
  name?: string | null;
  docMasterId?: number | null;
  annexureMasterId?: number | null;
  category?: string | null;
  isMandatory?: boolean | null;
}

export interface EoiSaveRequest {
  refNo: string;
  schemeId: number | null;
  /** Scheme Category Master names chosen on the form. */
  schemeCategories: string[];
  eoiCategoryId: number | null;
  description: string | null;
  publishedDate: string | null;
  closingDate: string | null;
  durationYears: number | null;
  /** The EMD and processing fee are taken by the backend from this year's Scheme Finance. */
  financialYear: string | null;
  isFeeExempted: boolean;
  saveAsDraft: boolean;
  requiredDocuments: EoiRequiredDocumentInput[];
  publishFields: unknown[];
  uploadFields: unknown[];
}

export interface EoiCommittee {
  eoiId: number;
  refNo: string;
  schemeName: string;
  description: string | null;
  approver: EoiUser | null;
  members: EoiUser[];
  /** Office order(s) constituting the committee, newest last. */
  officeOrders?: EoiAttachmentDto[] | null;
  canCreateCommittee?: boolean;
  committeeDisabledReason?: string | null;
}

/** An EOI open to applicants (EoiOpenNoticeDto). */
export interface EoiOpenNotice {
  id: number;
  refNo: string;
  schemeName: string;
  schemeCategory: string;
  eoiCategory: string | null;
  description: string | null;
  publishedDate: string | null;
  closingDate: string | null;
  durationYears: number | null;
  emdFee: number;
  processFee: number;
  isFeeExempted: boolean;
  myApplication: { id: number; applicationNo: string; status: string } | null;
  /** The list only (GET /eoi/notices): row number, Open | Closed, the "NEW" ribbon. */
  sNo?: number | null;
  status?: string | null;
  isNew?: boolean;
  /** What the signed-in caller may do now: view, apply, continue (a missing one is not allowed). */
  actions?: Record<string, ApiAction> | null;
}

/** GET /eoi/apply/notices/{id}: an open EOI with its required documents and published files (EoiOpenNoticeDetailDto). */
export interface EoiOpenNoticeDetail {
  notice: EoiOpenNotice;
  requiredDocuments: EoiRequiredDocument[];
  attachments: EoiAttachmentDto[];
  /** False until the applicant's Organization Registration Form is submitted. */
  otrCompleted: boolean;
  acceptsApplications: boolean;
  /** "Publish Details" custom fields with the values the department entered: information shown with the EOI. */
  publishedInfo?: EoiPublishedInfo[] | null;
  /** "Uploading Details" custom fields: what the applicant fills in when applying. */
  customFields?: { key: string; label: string; type: string; mandatory: boolean }[] | null;
}
