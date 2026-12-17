/** One appeal document (`EoiAppealDocumentDto`). Stage: Appeal (with the appeal) | Response (in the response window). */
export interface AuthorityAppealDocument {
  id: number;
  stage: string;
  title: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  url: string;
}

/** An appeal as the Appeal Authority sees it (`EoiAppealDto`, GET /api/eoi/appeals). */
export interface AuthorityAppeal {
  id: number;
  applicationId: number;
  applicationNo: string;
  organisationName: string | null;
  eoiId: number;
  refNo: string;
  schemeName: string;
  round: number;
  /** Submitted | Rejected | Accepted | AwaitingResponse | Lapsed | ResponseSubmitted | Redecided | Closed */
  status: string;
  resultAtAppeal: string;
  gradeAtAppeal: string | null;
  remarksAtAppeal: string | null;
  reason: string;
  submittedAt: string;
  authorityRemark: string | null;
  authorityBy: string | null;
  authorityAt: string | null;
  windowStart: string | null;
  windowEnd: string | null;
  requestedDocuments: string[];
  windowComment: string | null;
  windowExtended: boolean;
  responseText: string | null;
  responseSubmittedAt: string | null;
  redecidedStatus: string | null;
  redecidedGrade: string | null;
  redecidedRemark: string | null;
  redecidedAt: string | null;
  /** Upheld | Changed */
  outcome: string | null;
  supplementaryOrderId: number | null;
  closedAt: string | null;
  documents: AuthorityAppealDocument[];
  /** The signed-in Appeal Authority may accept or reject it now (status Submitted). */
  canAuthorityDecide: boolean;
}

export interface AuthorityAppealPage {
  items: AuthorityAppeal[];
  page: number;
  pageSize: number;
  totalCount: number;
  totalPages: number;
}
