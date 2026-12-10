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
  blockingAppeals?: { appealId: number; applicationNo: string; agencyName: string; status: string; waitingOn: string; waitingDays: number; overdue: boolean }[];
  warnings?: string[];
}

/**
 * An action the backend offers on a record (only what the caller's role may do now). `ifMatch`: send it as the
 * If-Match header; `fields`: the body it takes.
 */
export interface SanctionLink {
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  url: string;
  ifMatch?: string | null;
  fields?: SanctionFormField[] | null;
}

/** One field of a backend form (GET .../lines/form). `placeholder` holds the current value of an existing row. */
export interface SanctionFormField {
  key: string;
  label: string;
  type: 'text' | 'textarea' | 'number' | 'select' | 'multiselect' | string;
  required?: boolean;
  min?: number | null;
  max?: number | null;
  maxItems?: number | null;
  placeholder?: string | null;
  hint?: string | null;
  options?: { value: string; label: string }[] | null;
}

export interface SanctionFormSchema {
  title: string;
  submitAction: SanctionLink | null;
  fields: SanctionFormField[];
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

/** Where a row's district / sectors came from: the agency's EOI form, its OTR, or an officer's edit. */
export type SanctionSource = 'EoiForm' | 'Otr' | 'Edited';

/**
 * One agency's row, as printed: Application ID, agency, Sanction District, Sanction Sector (s), Grade, Sanction Target.
 * The target must lie in the grade's range (`gradeMinTarget` - `gradeMaxTarget`); by default it is the Max Range.
 */
export interface SanctionLine {
  id: number;
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  grade: string | null;
  districtId: number | null;
  districtName: string | null;
  sectors: { id: number; name: string }[];
  target: number | null;
  gradeMinTarget: number | null;
  gradeMaxTarget: number | null;
  /** "120 - 100" (Max - Min). */
  gradeRange: string | null;
  districtSource: SanctionSource | null;
  sectorSource: SanctionSource | null;
  sortOrder: number;
  /** form (GET the row's fields), save (PUT), delete (DELETE). */
  actions: Partial<Record<'form' | 'save' | 'delete', SanctionLink>>;
}

export interface SanctionMasterName {
  id: number;
  code: string;
  name: string;
}

/** What the agency's EOI form and OTR name, matched to the active masters (the row's defaults, EOI form first). */
export interface SanctionPlaces {
  eoiFormDistricts: SanctionMasterName[];
  eoiFormSectors: SanctionMasterName[];
  otrDistricts: SanctionMasterName[];
  otrSectors: SanctionMasterName[];
  unmatched: string[];
}

/** An agency of the empanelment order (the EOI's final approved list). */
export interface SanctionCompany {
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  grade: string | null;
  state: SanctionCompanyState;
  lineId: number | null;
  target: number;
  places: SanctionPlaces;
  /** form, add (POST, state Missing), exclude (PUT with a reason), include (DELETE, state Excluded). */
  actions: Partial<Record<'form' | 'add' | 'exclude' | 'include', SanctionLink>>;
}

/** An agency found by Application No. or SSO ID among the EOI's empanelled agencies. */
export interface SanctionCandidate {
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  grade: string | null;
  state: SanctionCompanyState;
  lineCount: number;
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

/** One printed target row, as frozen in a signed order's record. */
export interface SanctionRecordLine {
  applicationNo: string;
  agencyName: string;
  district: string;
  /** The sectors as printed, joined ("Apparel, Retail"). */
  sectors: string | null;
  grade: string | null;
  target: number | null;
}

export interface SanctionLineChange {
  applicationNo: string;
  agencyName: string;
  districtBefore: string | null;
  districtAfter: string | null;
  sectorsBefore: string | null;
  sectorsAfter: string | null;
  targetBefore: number | null;
  targetAfter: number | null;
}

/** What changed from the previous signed order of the same EOI (stored at e-sign). */
export interface SanctionOrderChanges {
  previousOrderNo: string;
  previousRevision: number | null;
  totalTargetBefore: number;
  totalTargetAfter: number;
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
  totalTarget: number;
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

/** A grade of the scheme with its target range; `range`: "120 - 100" (Max - Min). */
export interface SanctionGrade {
  grade: string;
  minTarget: number | null;
  maxTarget: number | null;
  range: string | null;
}

export interface SanctionOptions {
  districts: SanctionMasterName[];
  sectors: SanctionMasterName[];
  grades: SanctionGrade[];
  /** The financial years the order may carry (the EOI's financial period). */
  financialYears: string[];
}

export interface SanctionSigner {
  ssoId: string;
  name: string;
  designation: string | null;
  mobileMasked: string | null;
  canReceiveOtp: boolean;
  roles: string[];
}

/** Add (POST): the row is filled from the agency's EOI form / OTR and grade, then with these. Change (PUT): null keeps a value. */
export interface SanctionLineRequest {
  applicationId: number;
  districtId: number | null;
  /** One or more, in print order. */
  sectorIds: number[] | null;
  target: number | null;
}

export interface SanctionContentRequest {
  content?: SanctionContent | null;
  /** Null keeps the choice, '' clears it. */
  signerSsoId?: string | null;
  /** "2026-27"; null keeps it. */
  financialYear?: string | null;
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
  sectors: string[];
  target: number | null;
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
