import { DynamicFormField } from '../../core/models/admin-masters.model';

export interface EoiDocumentItem {
  sNo: number;
  name: string;
  size: string;
}

export interface SchemeTender {
  sNo: number;
  refNo: string;
  schemeName: string;
  schemeTitle?: string;
  schemeCategory: string;
  datePublished: string;
  closingDate: string;
  eoiDuration?: string;
  eoiCategory: string;
  eoiDescription: string;
  category?: string;
  code?: string;
  status?: 'Open' | 'Closed' | 'Draft' | 'Scheduled' | 'Cancelled';
  /** The signed-in applicant's own application to this EOI ("Draft", "Submitted", ...); null when they have none. */
  myApplicationStatus?: string | null;
  rfpDocSize?: string;
  sopDocSize?: string;
  preBidDate?: string;
  techBidDate?: string;
  emdFee?: string;
  processFee?: string;
  emdAmount?: number;
  processFeeAmount?: number;
  isFeeExempted?: boolean;
  attachedDocs?: EoiDocumentItem[];
  requiredDocs?: string[];
  annexures?: string[];
  publishFields?: DynamicFormField[];
  uploadFields?: DynamicFormField[];
  customFields?: DynamicFormField[];
  /** "Publish Details" information with its values, as applicants see it with the EOI. */
  publishedInfo?: { label: string; value: string }[];
  /** "Uploading Details" fields: details applicants fill in when they apply. */
  requiredFields?: { label: string; mandatory: boolean }[];
  committeeMembers?: string[];
  committeeApprover?: string;
  createdAt?: number;
  updatedAt?: number;
  publishedAt?: number;
  createdBy?: string;
  scheduledDate?: string;
  isActive?: boolean;
  isFrozen?: boolean;
  isNew?: boolean;
  /** From the backend: whether Edit is allowed, and why not. */
  isEditable?: boolean;
  editDisabledReason?: string | null;
  /** From the backend list: committee size (approver + members). */
  committeeCount?: number;
  /** From the backend: Create Committee is offered once the EOI has closed, and why not before. */
  canCreateCommittee?: boolean;
  committeeDisabledReason?: string | null;
  /** From the backend: an edit (of a closed EOI) needs a corrigendum uploaded first. */
  requiresCorrigendum?: boolean;
  /** The committee's office order(s), shown in the committee dialog. */
  committeeOfficeOrders?: { id: number; title: string; fileName: string }[];
  /**
   * From the backend list: the row actions the caller may take now (view, edit, committee, status). Undefined: the
   * list did not send any (applicants' open notices), the screen decides as before.
   */
  actions?: Record<string, unknown>;
}

/** A required-information / supporting-document entry for an EOI. */
export interface EoiRequiredInfoItem {
  sNo: number;
  name: string;
  note?: string;
}

/** An admin user that can be assigned to a scheme committee. */
export interface CommitteeAdmin {
  id: string;
  name: string;
  ssoId: string;
  role: string;
}

/** A file attached while configuring an EOI. */
export interface EoiAttachment {
  id: string;
  title: string;
  fileName: string;
  size: string;
  file: File;
}

/** A document file uploaded for a specific EOI document requirement. */
export interface EoiDocumentUpload {
  name?: string;
  fileName: string;
  size: string;
  file?: File;
}

export type EoiDurationUnit = 'Years';

/** Form model used by the "Configure New EOI / Edit EOI" modal. */
export interface EoiFormData {
  refNo: string;
  scheme: string;
  schemeCategory: string;
  publishedDate: string;
  submissionDate: string;
  eoiDurationValue: string;
  eoiDurationUnit: EoiDurationUnit;
  eoiCategory: string;
  description: string;
  /** "2026-27": the EMD and processing fee below are filled from its Scheme Finance and cannot be typed. */
  financialYear?: string;
  emdFee: string;
  processFee: string;
  attachments: EoiAttachment[];
  documents: string[];
  annexures: string[];
  /**
   * Documents / annexures the admin made optional on this EOI (names, lower case). Every listed document is
   * mandatory unless named here: new ones start mandatory and the admin can untick them.
   */
  optionalDocuments?: string[];
  publishFields?: DynamicFormField[];
  uploadFields?: DynamicFormField[];
  customFields?: DynamicFormField[];
  documentFiles?: Record<number, EoiDocumentUpload>;
  status?: 'Open' | 'Closed' | 'Draft' | 'Scheduled' | 'Cancelled';
  isFeeExempted?: boolean;
}

/** A scheme / tender as stored by the SCHEMES resource. */
export interface SchemeTenderItem extends SchemeTender {
  id?: string;
}
