import type { BadgeVariant } from '../../../shared/components/table/table.types';
import type { ApiLinks, WorkflowEvent } from '../order-api';

/** The order's text (backend SanctionOrderContent); every field may hold placeholders like {schemeName}. */
export type SanctionContent = Record<string, unknown>;

export interface SanctionEligibility {
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  canOpen: boolean;
  reasons: string[];
  approvedCount: number;
  appealDeadline: string | null;
  existingOrderId: number | null;
  existingStatus: string | null;
  blockingAppeals: {
    appealId: number;
    applicationNo: string;
    agencyName: string;
    status: string;
    waitingOn: string;
    since: string;
    waitingDays: number;
    overdue: boolean;
  }[];
  warnings: string[];
}

export interface SanctionListItem {
  id: number;
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  orderNo: string | null;
  revisionNo: number | null;
  status: string;
  financialYear: string;
  companies: number;
  totalTarget: number;
  preparedBy: string;
  preparedAt: string;
  signedByName: string | null;
  signedAt: string | null;
  publishedAt: string | null;
}

export interface SanctionName {
  id: number;
  name: string;
}

export interface SanctionLine {
  id: number;
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  grade: string | null;
  districtId: number | null;
  districtName: string | null;
  sectors: SanctionName[];
  target: number | null;
  gradeMinTarget: number | null;
  gradeMaxTarget: number | null;
  gradeRange: string | null;
  districtSource: string | null;
  sectorSource: string | null;
  sortOrder: number;
  actions: ApiLinks;
}

export interface SanctionCompany {
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  grade: string | null;
  /** OnOrder | Excluded | Missing */
  state: string;
  lineId: number | null;
  target: number;
  actions: ApiLinks;
}

export interface SanctionExclusion {
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  reason: string;
  by: string;
  at: string;
}

export interface SanctionDraft {
  draftNo: number;
  generatedBy: string;
  generatedAt: string;
  sizeBytes: number;
  isCurrent: boolean;
  url: string;
}

export interface SanctionDetail {
  id: number;
  eoiId: number;
  eoiRefNo: string;
  schemeId: number;
  schemeName: string;
  orderNo: string | null;
  status: string;
  financialYear: string;
  revisionNo: number | null;
  templateVersion: number | null;
  content: SanctionContent;
  printedContent: SanctionContent;
  signer: { ssoId: string; name: string } | null;
  totalTarget: number;
  lines: SanctionLine[];
  exclusions: SanctionExclusion[];
  companies: SanctionCompany[];
  blockers: { rule: string; message: string }[];
  resultsChanged: boolean;
  /** What the caller may do now: edit, generate, discard, esign, publish, cancel. */
  actions: string[];
  drafts: SanctionDraft[];
  signedUrl: string | null;
  preparedBy: string;
  preparedAt: string;
  signedByName: string | null;
  signedAt: string | null;
  publishedAt: string | null;
  cancelReason: string | null;
  concurrencyStamp: string;
  timeline: WorkflowEvent[];
  placeholders: string[];
}

export interface SanctionOption {
  id: number;
  code: string;
  name: string;
}

/** GET /{id}/candidates/lookup: an applicant of the EOI with a published result. */
export interface SanctionCandidate {
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  grade: string | null;
  /** OnOrder | Excluded | Missing */
  state: string;
  lineCount: number;
  /** Approved in a result round; false for a rejected applicant the preparer may still add. */
  empanelled: boolean;
}
export interface SanctionOptions {
  districts: SanctionOption[];
  sectors: SanctionOption[];
  grades: { grade: string; minTarget: number | null; maxTarget: number | null; range: string | null }[];
  financialYears: string[];
}

export interface MySanctionOrder {
  id: number;
  orderNo: string;
  revisionNo: number | null;
  supersedesOrderNo: string | null;
  eoiRefNo: string;
  schemeName: string;
  financialYear: string;
  signedAt: string | null;
  publishedAt: string | null;
  totalTarget: number;
  lines: { applicationNo: string; districtName: string | null; sectors: string[]; target: number | null; grade: string | null }[];
  signedUrl: string;
}

export const SANCTION_STATUS_BADGE: Record<string, BadgeVariant> = {
  Draft: 'submitted',
  Signed: 'info',
  Released: 'success',
  Cancelled: 'danger',
  Discarded: 'neutral'
};

/** True when the order's `actions` include `name` (the backend decides). */
export function canDo(order: Pick<SanctionDetail, 'actions'> | null | undefined, name: string): boolean {
  return !!order?.actions?.some(a => a.toLowerCase() === name.toLowerCase());
}
