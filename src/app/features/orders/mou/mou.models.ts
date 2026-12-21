import type { BadgeVariant } from '../../../shared/components/table/table.types';
import type { ApiLinks, WorkflowEvent } from '../order-api';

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
  actions: ApiLinks;
}

export interface MouItem {
  id: number | null;
  eoiId: number;
  eoiRefNo: string;
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  sanctionedTarget: number;
  /** Pending | Uploaded | Accepted | Rejected */
  status: string;
  withdrawn: boolean;
  uploads: number;
  lastUploadedAt: string | null;
  templateVersion: number | null;
  rejectReason: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  ipaId: number | null;
  concurrencyStamp: string | null;
  /** view, file, accept, reject, ipa */
  actions: ApiLinks;
}

export interface MouList {
  eoi: MouEoi;
  items: MouItem[];
  actions: ApiLinks;
}

export interface MouTemplate {
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  source: string;
  version: number | null;
  publishedVersion: number | null;
  latestIsPublished: boolean;
  content: Record<string, unknown>;
  versions: { version: number; createdBy: string; createdAt: string; publishedBy: string | null; publishedAt: string | null; actions: ApiLinks }[];
  placeholders: string[];
  blanks: string[];
  canEdit: boolean;
  actions: ApiLinks;
}

export interface MouDetail {
  mou: MouItem;
  uploads: { uploadNo: number; templateVersion: number; fileName: string; sizeBytes: number; uploadedBy: string; uploadedAt: string; url: string; actions: ApiLinks }[];
  timeline: WorkflowEvent[];
}

export interface MyMou {
  eoiId: number;
  eoiRefNo: string;
  schemeName: string;
  sanctionOrderNo: string;
  sanctionedTarget: number;
  status: string;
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
  actions: ApiLinks;
}

export const MOU_STATUS_BADGE: Record<string, BadgeVariant> = {
  Pending: 'neutral',
  Uploaded: 'submitted',
  Accepted: 'success',
  Rejected: 'danger'
};
