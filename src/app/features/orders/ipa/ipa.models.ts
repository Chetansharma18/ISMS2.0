import type { BadgeVariant } from '../../../shared/components/table/table.types';
import type { ApiLinks, FormField, WorkflowEvent } from '../order-api';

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
  actions: ApiLinks;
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
  /** Draft | Signed | Published | Discarded | Withdrawn */
  status: string;
  totalTarget: number;
  ownTarget: number;
  poolTarget: number;
  totalBudget: number;
  createdAt: string;
  signedAt: string | null;
  signedByName: string | null;
  publishedAt: string | null;
  pdfUrl: string;
  /** view, pdf, save, discard */
  actions: ApiLinks;
}

export interface IpaCompany {
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  mouStatus: string;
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
  /** create, draft, withdraw */
  actions: ApiLinks;
}

export interface IpaBlocker {
  rule?: string;
  message: string;
  [key: string]: unknown;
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
  withdrawals: { applicationId: number; applicationNo: string; agencyName: string; reason: string; freedTarget: number; by: string; at: string }[];
  ready: IpaListItem[];
  blocked: { ipa: IpaListItem; blockers: IpaBlocker[] }[];
  toPublish: IpaListItem[];
  canSign: boolean;
  canPublish: boolean;
  canEdit: boolean;
  canCreate: boolean;
  actions: ApiLinks;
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
  durationDays: number | null;
  durationHours: number | null;
  ojtHours: number | null;
  hoursLabel: string;
  minEducation: string | null;
  residential: string | null;
  residentialCategory: string | null;
  costC: number;
  costH: number;
  traineesPerBatch: number;
  cycles: number;
  costPerTrainee: number;
  costPerBatch: number;
  budget: number;
  target: number;
}

export interface IpaDetail {
  ipa: IpaListItem;
  schemeName: string;
  financialYear: string;
  sanctionOrderNo: string;
  templateVersion: number | null;
  content: Record<string, unknown>;
  printedContent: Record<string, unknown>;
  lines: IpaLine[];
  totals: { trainees: number; costPerBatch: number; target: number; budget: number };
  sanctionPlaces: { districtId: number | null; districtName: string | null; sectors: { id: number; name: string }[]; target: number }[];
  sanctioned: number;
  ownRemaining: number;
  poolAvailable: number;
  blockers: IpaBlocker[];
  /** save, discard, pdf, form, sign, publish, summary */
  actions: ApiLinks;
  concurrencyStamp: string;
  timeline: WorkflowEvent[];
  placeholders: string[];
  budget: { schemeFinanceReady: boolean; schemeAvailable: number | null; thisIpa: number; afterThisIpa: number | null; held: boolean };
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
  actions: ApiLinks;
  status: string;
}

export const IPA_STATUS_BADGE: Record<string, BadgeVariant> = {
  Draft: 'submitted',
  Signed: 'info',
  Published: 'success',
  Discarded: 'neutral',
  Withdrawn: 'neutral'
};

/** Keys of an IPA row that the backend takes as numbers (ids and amounts). */
const NUMBER_KEYS = new Set(['districtId', 'sectorId', 'courseId', 'durationDays', 'durationHours', 'ojtHours', 'costC', 'costH', 'traineesPerBatch', 'cycles']);

/** An IPA row as the form edits it: ids as strings (the select options' values), the rest as stored. */
export function lineToForm(line: IpaLine, items: readonly FormField[]): Record<string, unknown> {
  const row: Record<string, unknown> = {};
  for (const f of items) {
    const v = (line as unknown as Record<string, unknown>)[f.key];
    row[f.key] = f.type === 'select' && v !== null && v !== undefined ? String(v) : v ?? null;
  }
  return row;
}

/** An edited row as IpaLineRequest: ids and amounts as numbers, empty values as null. */
export function formToLine(row: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(row)) {
    if (v === '' || v === undefined) out[k] = null;
    else if (NUMBER_KEYS.has(k)) out[k] = v === null ? null : Number.isFinite(Number(v)) ? Number(v) : null;
    else out[k] = v;
  }
  return out;
}
