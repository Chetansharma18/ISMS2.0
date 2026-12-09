/** Response and request shapes of /api/sanction-orders (backend Features/SanctionOrders/Dto). */

export type SanctionStatus = 'Draft' | 'Signed' | 'Released' | 'Cancelled' | 'Discarded';
export type SanctionAction = 'edit' | 'generate' | 'discard' | 'esign' | 'publish' | 'cancel';
export type SanctionCompanyState = 'OnOrder' | 'Excluded' | 'Missing';

/** The order text. Fields may hold {schemeName}, {eoiRef}, {eoiDate}, {financialYear}, {totalTarget}, {empanelmentOrders}. */
export interface SanctionContent {
  headerTitle?: string | null;
  headerSubtitle?: string | null;
  headerAddress?: string | null;
  fileNo?: string | null;
  dated?: string | null;
  title?: string | null;
  subject?: string | null;
  reference?: string | null;
  preamble?: string | null;
  terms?: string[] | null;
  copyTo?: string[] | null;
  dispatchFileNo?: string | null;
  dispatchDated?: string | null;
  signatoryName?: string | null;
  signatoryDesignation?: string | null;
  /** Contact lines at the foot of the letter. */
  footerLines?: string[] | null;
}

export interface SanctionEligibility {
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  canOpen: boolean;
  reasons: string[];
  approvedCount: number;
  appealDeadline: string | null;
  existingOrderId: number | null;
  existingStatus: SanctionStatus | null;
}

export interface SanctionListItem {
  id: number;
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  orderNo: string | null;
  revisionNo: number | null;
  status: SanctionStatus;
  financialYear: string;
  companies: number;
  totalTarget: number;
  totalAmount: number;
  preparedBy: string;
  preparedAt: string;
  signedByName: string | null;
  signedAt: string | null;
  publishedAt: string | null;
}

export interface PagedResult<T> {
  items: T[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export interface SanctionLine {
  id: number;
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  grade: string | null;
  districtId: number | null;
  districtName: string | null;
  sectorId: number | null;
  sectorName: string | null;
  target: number | null;
  amount: number | null;
  category: string | null;
  sortOrder: number;
}

export interface SanctionMasterName {
  id: number;
  code: string;
  name: string;
}

export interface SanctionCompany {
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  grade: string | null;
  state: SanctionCompanyState;
  lineCount: number;
  target: number;
  suggestions: { districts: SanctionMasterName[]; sectors: SanctionMasterName[]; unmatched: string[] };
}

export interface SanctionExclusion {
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  reason: string;
  by: string;
  at: string;
}

export interface SanctionBlocker {
  rule: string;
  message: string;
}

export interface SanctionDraft {
  draftNo: number;
  generatedBy: string;
  generatedAt: string;
  sizeBytes: number;
  isCurrent: boolean;
  url: string;
}

export interface SanctionTimelineEntry {
  id: number;
  action: string;
  fromStatus: string | null;
  toStatus: string | null;
  actorSsoId: string;
  actorName: string | null;
  remark: string | null;
  at: string;
}

/** One printed target line, as frozen in a signed order's record. */
export interface SanctionRecordLine {
  applicationNo: string;
  agencyName: string;
  district: string;
  sector: string;
  category: string | null;
  grade: string | null;
  target: number | null;
  amount: number | null;
}

export interface SanctionLineChange {
  applicationNo: string;
  agencyName: string;
  district: string;
  sector: string;
  targetBefore: number | null;
  targetAfter: number | null;
  amountBefore: number | null;
  amountAfter: number | null;
  categoryBefore: string | null;
  categoryAfter: string | null;
}

/** What changed from the previous signed order of the same EOI (stored at e-sign). */
export interface SanctionOrderChanges {
  previousOrderNo: string;
  previousRevision: number | null;
  totalTargetBefore: number;
  totalTargetAfter: number;
  totalAmountBefore: number;
  totalAmountAfter: number;
  linesAdded: SanctionRecordLine[];
  linesRemoved: SanctionRecordLine[];
  linesChanged: SanctionLineChange[];
  agenciesAdded: string[];
  agenciesRemoved: string[];
  textChanged: string[];
  hasChanges: boolean;
}

/** One sanction order the EOI ever had (oldest first). */
export interface SanctionRevision {
  id: number;
  orderNo: string | null;
  revisionNo: number | null;
  status: SanctionStatus;
  totalTarget: number;
  templateVersion: number | null;
  preparedAt: string;
  signedAt: string | null;
  signedByName: string | null;
  publishedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  discardedAt: string | null;
  supersedesOrderId: number | null;
  snapshotHash: string | null;
  isCurrent: boolean;
}

export interface SanctionOrderRef {
  id: number;
  orderNo: string | null;
  revisionNo: number | null;
  status: SanctionStatus;
  cancelledAt: string | null;
  cancelReason: string | null;
}

export interface SanctionOrderDetail {
  id: number;
  eoiId: number;
  eoiRefNo: string;
  schemeId: number;
  schemeName: string;
  orderNo: string | null;
  status: SanctionStatus;
  financialYear: string;
  revisionNo: number | null;
  templateVersion: number | null;
  /** The cancelled order of the same EOI this one replaces, and the order that replaced this one. */
  supersedes: SanctionOrderRef | null;
  supersededBy: SanctionOrderRef | null;
  changes: SanctionOrderChanges | null;
  /** SHA-256 of the record frozen at e-sign; printed on the signed PDF. */
  snapshotHash: string | null;
  eoiHistory: SanctionRevision[];
  content: SanctionContent;
  printedContent: SanctionContent;
  signer: { ssoId: string; name: string } | null;
  budgetOverrunReason: string | null;
  totalTarget: number;
  budget: { schemeBudget: number; totalAmount: number; isOverBudget: boolean };
  lines: SanctionLine[];
  exclusions: SanctionExclusion[];
  companies: SanctionCompany[];
  blockers: SanctionBlocker[];
  resultsChanged: boolean;
  actions: SanctionAction[];
  drafts: SanctionDraft[];
  signedUrl: string | null;
  preparedBy: string;
  preparedAt: string;
  updatedBy: string | null;
  updatedAt: string | null;
  signedBy: string | null;
  signedByName: string | null;
  signedAt: string | null;
  publishedBy: string | null;
  publishedAt: string | null;
  cancelledBy: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  concurrencyStamp: string;
  timeline: SanctionTimelineEntry[];
  /** What the text may hold, filled in on the PDF (from the backend). */
  placeholders: string[];
}

export interface SanctionOptions {
  districts: SanctionMasterName[];
  sectors: SanctionMasterName[];
  grades: string[];
}

export interface SanctionSigner {
  ssoId: string;
  name: string;
  designation: string | null;
  mobileMasked: string | null;
  canReceiveOtp: boolean;
  roles: string[];
}

export interface SanctionLineRequest {
  applicationId: number;
  districtId: number | null;
  sectorId: number | null;
  target: number | null;
  amount: number | null;
  category: string | null;
}

export interface SanctionContentRequest {
  content?: SanctionContent | null;
  /** Null keeps the choice, '' clears it. */
  signerSsoId?: string | null;
  budgetOverrunReason?: string | null;
}

export type SanctionTemplateSource = 'Scheme' | 'Default' | 'BuiltIn';

export interface SanctionTemplateScheme {
  schemeId: number | null;
  name: string;
  activeVersion: number | null;
  savedAt: string | null;
}

export interface SanctionEffectiveTemplate {
  schemeId: number | null;
  source: SanctionTemplateSource;
  templateId: number | null;
  version: number | null;
  content: SanctionContent;
  /** What the text may hold, filled in on the PDF (from the backend). */
  placeholders: string[];
}

export interface SanctionTemplate {
  id: number;
  schemeId: number | null;
  schemeName: string | null;
  version: number;
  isActive: boolean;
  content: SanctionContent;
  createdBy: string;
  createdAt: string;
}

/** A released sanction order in the register. */
export interface PublishedSanctionOrder {
  id: number;
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  orderNo: string;
  revisionNo: number | null;
  financialYear: string;
  agencies: number;
  totalTarget: number;
  totalAmount: number;
  signedByName: string | null;
  signedAt: string | null;
  publishedBy: string | null;
  publishedAt: string | null;
  supersedesOrderNo: string | null;
  snapshotHash: string | null;
  signedSha256: string | null;
  signedSizeBytes: number;
  downloadUrl: string;
}

export interface SanctionEoiHistoryOrder {
  id: number;
  orderNo: string | null;
  revisionNo: number | null;
  status: SanctionStatus;
  totalTarget: number;
  agencies: number;
  templateVersion: number | null;
  preparedAt: string;
  preparedBy: string;
  signedAt: string | null;
  signedByName: string | null;
  publishedAt: string | null;
  cancelledAt: string | null;
  cancelReason: string | null;
  discardedAt: string | null;
  supersedesOrderNo: string | null;
  supersededByOrderNo: string | null;
  changes: SanctionOrderChanges | null;
  snapshotHash: string | null;
  /** Set when the order was signed (released or cancelled later): its e-signed PDF can be downloaded. */
  downloadUrl: string | null;
}

export interface SanctionEoiHistory {
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  releasedOrderId: number | null;
  releasedOrderNo: string | null;
  orders: SanctionEoiHistoryOrder[];
}

export interface MySanctionLine {
  applicationNo: string;
  districtName: string | null;
  sectorName: string | null;
  target: number | null;
  amount: number | null;
  category: string | null;
  grade: string | null;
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
  lines: MySanctionLine[];
  signedUrl: string;
}
