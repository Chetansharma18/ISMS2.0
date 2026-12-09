import type { SanctionTimelineEntry as WorkflowEvent } from '../sanction-orders/sanction-orders.models';

/** Pending: nothing uploaded. Uploaded: waiting for the department. Rejected: returned, upload again. Accepted: final. */
export type MouStatus = 'Pending' | 'Uploaded' | 'Accepted' | 'Rejected';

export interface MouParagraph {
  text: string;
  align: 'justify' | 'center' | null;
  bold: boolean;
}

export interface MouRecital {
  letter: string;
  text: string;
}

export interface MouClause {
  no: string | null;
  text: string;
  kind: 'clause' | 'heading';
  level: 1 | 2 | 3;
}

export interface MouArticle {
  title: string;
  items: MouClause[];
}

/**
 * The MoU text. Placeholders {scheme}, {eoiRef}, {eoiDate}, {sanctionRef}, {sanctionDate}, {year} are filled in when
 * printed; {blank}, {blankShort}, {blankLong} print as lines to fill in by hand; **text** prints bold.
 */
export interface MouContent {
  title: string | null;
  subtitle: string | null;
  opening: MouParagraph[] | null;
  recitalsTitle: string | null;
  recitals: MouRecital[] | null;
  agreeLine: string | null;
  articles: MouArticle[] | null;
  closing: string | null;
}

export interface MouEoi {
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  sanctionOrderNo: string;
  sanctionReleasedAt: string | null;
  agencies: number;
  pending: number;
  uploaded: number;
  accepted: number;
  rejected: number;
  withdrawn: number;
  publishedVersion: number | null;
  latestVersion: number | null;
}

export interface MouTemplateVersion {
  version: number;
  createdBy: string;
  createdAt: string;
  publishedBy: string | null;
  publishedAt: string | null;
}

export interface MouTemplate {
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  source: 'Saved' | 'BuiltIn';
  version: number | null;
  publishedVersion: number | null;
  latestIsPublished: boolean;
  content: MouContent;
  versions: MouTemplateVersion[];
  /** Filled in when printed (from the backend). */
  placeholders: string[];
  /** Printed as lines the agency fills in by hand. */
  blanks: string[];
  /** The signed-in user may save and publish (MouTemplates POST). */
  canEdit: boolean;
}

export interface MouItem {
  /** Null while the agency has uploaded nothing. */
  id: number | null;
  eoiId: number;
  eoiRefNo: string;
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  sanctionedTarget: number;
  status: MouStatus;
  withdrawn: boolean;
  uploads: number;
  lastUploadedAt: string | null;
  templateVersion: number | null;
  rejectReason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  /** The company's first IPA, once the MoU is accepted. */
  ipaId: number | null;
  concurrencyStamp: string | null;
  actions: ('accept' | 'reject')[];
}

export interface MouList {
  eoi: MouEoi;
  items: MouItem[];
}

export interface MouUpload {
  uploadNo: number;
  templateVersion: number;
  fileName: string;
  sizeBytes: number;
  uploadedBy: string;
  uploadedAt: string;
  url: string;
}

export interface MouDetail {
  mou: MouItem;
  uploads: MouUpload[];
  timeline: WorkflowEvent[];
}

export interface MyMou {
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  sanctionOrderNo: string;
  sanctionedTarget: number;
  status: MouStatus;
  withdrawn: boolean;
  publishedVersion: number | null;
  canDownload: boolean;
  canUpload: boolean;
  uploads: number;
  lastUploadedAt: string | null;
  rejectReason: string | null;
  reviewedAt: string | null;
  downloadUrl: string | null;
  uploadedFileUrl: string | null;
}
