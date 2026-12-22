import type { EoiApplication, EoiApplyDocument } from '../../eoi/components/scheme-form/eoi-apply.model';

/*
 * The applicant's view of an application on EOI Status (GET /api/eoi/apply/applications[/{id}], EoiApplicationDto).
 * The committee's decision stays hidden ("UnderReview") until the result orders are e-signed and released.
 */

export interface EoiClarification {
  /** Names of the documents the committee asked for. */
  documents: string[];
  comment: string | null;
  requestedAt: string | null;
  dueAt: string | null;
  respondedAt: string | null;
  isOpen: boolean;
  uploads: EoiApplyDocument[];
}

/** Present only after the results are published. */
export interface EoiDecision {
  /** Approved | Rejected */
  status: string;
  grade: string | null;
  remarks: string | null;
  decidedAt: string | null;
}

export interface EoiPublishedOrder {
  id: number;
  orderNo: string;
  publishedAt: string;
  url: string;
}

export interface EoiAppealDocument {
  id: number;
  /** Appeal | Response */
  stage: string;
  title: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  url: string;
}

export interface EoiAppeal {
  id: number;
  /** The published result round appealed against (1 = main results, 2+ = a supplementary order). */
  round: number;
  /** Submitted | Rejected | Accepted | Closed (the hearing of an accepted appeal is offline) */
  status: string;
  resultAtAppeal: string;
  gradeAtAppeal: string | null;
  reason: string;
  submittedAt: string;
  authorityRemark: string | null;
  authorityAt: string | null;
  redecidedStatus: string | null;
  redecidedGrade: string | null;
  redecidedRemark: string | null;
  redecidedAt: string | null;
  /** Upheld | Changed */
  outcome: string | null;
  closedAt: string | null;
  documents: EoiAppealDocument[];
}

export interface EoiAppealInfo {
  canAppeal: boolean;
  appealDeadline: string | null;
  cannotAppealReason: string | null;
  /** The latest appeal (any round). */
  appeal: EoiAppeal | null;
  /** The published round that can be appealed now (1, or the latest supplementary round that lists this application). */
  round?: number | null;
}

export interface EoiStatusApplication extends EoiApplication {
  clarification: EoiClarification | null;
  decision: EoiDecision | null;
  resultOrder: EoiPublishedOrder | null;
  appeal: EoiAppealInfo | null;
}

export interface EoiStatusPage {
  items: EoiStatusApplication[];
  page: number;
  pageSize: number;
  totalCount: number;
}
