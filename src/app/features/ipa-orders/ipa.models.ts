import type { SanctionTimelineEntry } from '../sanction-orders/sanction-orders.models';

export type IpaStatus = 'Draft' | 'Signed' | 'Published' | 'Discarded';

/**
 * The printed text of an IPA. Placeholders {schemeName}, {eoiRef}, {financialYear}, {sanctionOrderNo}, {sanctionDate},
 * {agencyName}, {ipaSeq} ("IPA-2") and {ipaOrdinal} ("2nd") are filled in when shown or printed.
 */
export interface IpaContent {
  headerTitle: string | null;
  headerSubtitle: string | null;
  headerAddress: string | null;
  fileNo: string | null;
  dated: string | null;
  recipientName: string | null;
  recipientAddress1: string | null;
  recipientAddress2: string | null;
  recipientSar: string | null;
  reference: string | null;
  subject: string | null;
  preamble: string | null;
  piaName: string | null;
  sdcAddress: string | null;
  qualificationNote: string | null;
  qualificationTitle: string | null;
  qualificationText: string | null;
  terms: string[] | null;
  copyTo: string[] | null;
  signatoryTitle: string | null;
  signatorySub: string | null;
  /** Contact lines at the foot of the letter. */
  footerLines: string[] | null;
}

export interface IpaEoi {
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  sanctionOrderNo: string;
  financialYear: string;
  companies: number;
  mouAccepted: number;
  drafts: number;
  signed: number;
  published: number;
  withdrawn: number;
  sanctionedTarget: number;
  issuedTarget: number;
  poolAvailable: number;
}

export interface IpaListItem {
  id: number;
  eoiId: number;
  eoiRefNo: string;
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  seqNo: number;
  seqLabel: string;
  ipaNo: string | null;
  status: IpaStatus;
  totalTarget: number;
  ownTarget: number;
  poolTarget: number;
  totalBudget: number;
  createdAt: string;
  signedAt: string | null;
  signedByName: string | null;
  publishedAt: string | null;
  pdfUrl: string;
}

/** Per company: sanctioned, issued (signed or published), reserved by its open draft, own target still to give. */
export interface IpaCompany {
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  mouStatus: 'Pending' | 'Uploaded' | 'Accepted' | 'Rejected';
  withdrawn: boolean;
  sanctioned: number;
  issued: number;
  issuedOwn: number;
  receivedFromPool: number;
  reserved: number;
  remaining: number;
  issuedCount: number;
  openDraftId: number | null;
  canCreate: boolean;
  ipas: IpaListItem[];
}

export interface IpaBlocker {
  rule: string;
  message: string;
}

export interface IpaWithdrawal {
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  reason: string;
  freedTarget: number;
  by: string;
  at: string;
}

export interface IpaSummary {
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  sanctionOrderNo: string;
  sanctionDate: string;
  financialYear: string;
  sanctionedTarget: number;
  issuedTarget: number;
  poolFreed: number;
  poolAvailable: number;
  companies: IpaCompany[];
  withdrawals: IpaWithdrawal[];
  /** Drafts "Sign all" signs, drafts it leaves out (and why), and signed IPAs "Publish all" sends. */
  ready: IpaListItem[];
  blocked: { ipa: IpaListItem; blockers: IpaBlocker[] }[];
  toPublish: IpaListItem[];
  canSign: boolean;
  canPublish: boolean;
  canEdit: boolean;
  canCreate: boolean;
}

export interface IpaLine {
  id: number;
  sortOrder: number;
  districtId: number | null;
  districtName: string | null;
  sectorId: number | null;
  sectorName: string | null;
  courseId: number | null;
  courseName: string | null;
  courseCode: string | null;
  courseCategory: string | null;
  /** Days of the chosen R/NR, from Finance Master (read-only). */
  durationDays: number | null;
  durationHours: number | null;
  ojtHours: number | null;
  /** "940 Hrs (850+90 OJT)" */
  hoursLabel: string;
  minEducation: string | null;
  residential: string | null;
  residentialCategory: string | null;
  /** Class fee C and hostel fee H of the course, from Finance Master (read-only). */
  costC: number;
  costH: number;
  traineesPerBatch: number;
  cycles: number;
  target: number;
  costPerTrainee: number;
  costPerBatch: number;
  budget: number;
}

export interface IpaSummaryRow {
  particular: string;
  value: string;
}

export interface IpaDetail {
  ipa: IpaListItem;
  schemeName: string;
  financialYear: string;
  sanctionOrderNo: string;
  templateVersion: number | null;
  content: IpaContent;
  printedContent: IpaContent;
  lines: IpaLine[];
  summary: IpaSummaryRow[];
  /** What this IPA may still take: the company's own remaining target first, then the free pool. */
  sanctioned: number;
  ownRemaining: number;
  poolAvailable: number;
  blockers: IpaBlocker[];
  /** What the caller may do now (backend links): save, discard, pdf, form, sign, publish, summary. */
  actions: Partial<Record<'view' | 'pdf' | 'save' | 'discard' | 'form' | 'summary' | 'sign' | 'publish', { method: string; url: string; ifMatch?: string | null }>>;
  snapshotHash: string | null;
  concurrencyStamp: string;
  timeline: SanctionTimelineEntry[];
  /** What the text may hold, filled in on the PDF (from the backend). */
  placeholders: string[];
  /** The scheme budget against this IPA (RSLDC users only; never printed or sent to a company). */
  budget: IpaBudget;
}

/**
 * SchemeAvailable: the scheme budget left now; AfterThisIpa: left once this draft is signed; Held: the draft is otherwise
 * ready but the budget left does not cover it ("Budget is low"). A row's batch size is its course's (courseBatchSizes),
 * else batchSize.
 */
export interface IpaBudget {
  schemeFinanceReady: boolean;
  schemeAvailable: number | null;
  thisIpa: number;
  afterThisIpa: number | null;
  held: boolean;
  /** Trainees per batch of a row without a priced course (30). */
  batchSize: number;
  reservedByThisIpa: number;
  /** Each priced course's own trainees per batch (Course Finance), by course id. */
  courseBatchSizes: Record<string, number>;
}

/** What a person enters on a row. C, H and days are filled by the server from Finance Master (sent as null). */
export interface IpaLineRequest {
  districtId: number | null;
  sectorId: number | null;
  courseId: number | null;
  courseName: string | null;
  courseCode: string | null;
  courseCategory: string | null;
  durationDays: null;
  durationHours: number | null;
  ojtHours: number | null;
  minEducation: string | null;
  residential: string | null;
  residentialCategory: string | null;
  costC: null;
  costH: null;
  traineesPerBatch: number;
  cycles: number;
}

export interface IpaOption {
  id: number;
  code: string;
  name: string;
}

export interface IpaCourseOption extends IpaOption {
  sectorId: number | null;
  sectorName?: string | null;
  category?: string | null;
  durationHours: number | null;
  ojtHours?: number | null;
  hoursLabel?: string;
  /** Course Master delivery. */
  daysResidential?: number | null;
  daysNonResidential?: number | null;
  minQualification?: string | null;
}

export interface IpaOptions {
  districts: IpaOption[];
  sectors: IpaOption[];
  courses: IpaCourseOption[];
}

export interface IpaTemplate {
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  source: 'Saved' | 'BuiltIn';
  version: number | null;
  content: IpaContent;
  versions: { version: number; createdBy: string; createdAt: string }[];
  /** What the text may hold, filled in on each IPA (from the backend). */
  placeholders: string[];
  /** The signed-in user may save a new version (IpaTemplates POST). */
  canEdit: boolean;
}

export interface MyIpa {
  id: number;
  ipaNo: string;
  seqLabel: string;
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  financialYear: string;
  totalTarget: number;
  signedAt: string | null;
  publishedAt: string | null;
  lines: { districtName: string | null; sectorName: string | null; courseName: string | null; courseCode: string | null; traineesPerBatch: number; cycles: number; target: number }[];
  pdfUrl: string;
}
