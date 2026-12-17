import type { BadgeVariant } from '../../../../shared/components/table/table.types';

/** One appeal as the backend returns it (EoiAppealDto). */
export interface EoiAppeal {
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
  outcome: string | null;
  supplementaryOrderId: number | null;
  closedAt: string | null;
  documents: EoiAppealDocument[];
  /** Buttons, decided by the backend for the signed-in user. */
  canSetWindow: boolean;
  canRedecide: boolean;
  canAuthorityDecide: boolean;
}

export interface EoiAppealDocument {
  id: number;
  stage: string;
  title: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  uploadedAt: string;
  url: string;
}

/** A list row: the appeal plus its running number. */
export interface AppealRow extends EoiAppeal {
  sNo: number;
  statusLabel: string;
}

export interface AppealPage {
  items: EoiAppeal[];
  totalCount: number;
  totalPages: number;
}

const asRecord = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};

/** A page of GET /eoi/appeals or .../notices/{eoiId}/appeals (`{ items, totalCount, totalPages }`, any casing, or `{ data }`). */
export function toAppealPage(response: unknown): AppealPage {
  if (Array.isArray(response)) return { items: response as EoiAppeal[], totalCount: response.length, totalPages: 1 };
  const root = asRecord(response);
  const body = root['items'] ?? root['Items'] ? root : asRecord(root['data']);
  const items = (body['items'] ?? body['Items']) as unknown;
  const list = Array.isArray(items) ? (items as EoiAppeal[]) : [];
  const total = Number(body['totalCount'] ?? body['TotalCount'] ?? list.length);
  const pages = Number(body['totalPages'] ?? body['TotalPages'] ?? 1);
  return {
    items: list,
    totalCount: Number.isFinite(total) ? total : list.length,
    totalPages: Number.isFinite(pages) && pages > 0 ? pages : 1
  };
}

/** The appeal in a `{ data }` envelope or as it is. */
export function toAppeal(response: unknown): EoiAppeal | null {
  const root = asRecord(response);
  const body = root['id'] === undefined && root['data'] ? asRecord(root['data']) : root;
  return body['id'] === undefined ? null : (body as unknown as EoiAppeal);
}

export const APPEAL_STATUSES: readonly { value: string; label: string }[] = [
  { value: 'Submitted', label: 'Submitted' },
  { value: 'Accepted', label: 'Accepted' },
  { value: 'Rejected', label: 'Rejected' },
  { value: 'AwaitingResponse', label: 'Awaiting Response' },
  { value: 'ResponseSubmitted', label: 'Response Submitted' },
  { value: 'Lapsed', label: 'Lapsed' },
  { value: 'Redecided', label: 'Re-decided' },
  { value: 'Closed', label: 'Closed' }
];

/** "AwaitingResponse" -> "Awaiting Response". */
export function appealStatusLabel(status: string | null | undefined): string {
  const value = (status ?? '').trim();
  return APPEAL_STATUSES.find(s => s.value.toLowerCase() === value.toLowerCase())?.label ?? value.replace(/([a-z])([A-Z])/g, '$1 $2');
}

/** Badge colour of an appeal status in the table. */
export const APPEAL_STATUS_BADGE: Record<string, BadgeVariant> = {
  Submitted: 'submitted',
  Accepted: 'info',
  'Awaiting Response': 'warning',
  'Response Submitted': 'info',
  'Re-decided': 'info',
  Rejected: 'danger',
  Lapsed: 'neutral',
  Closed: 'success'
};

export function toAppealRows(items: readonly EoiAppeal[], offset = 0): AppealRow[] {
  return items.map((a, i) => ({ ...a, sNo: offset + i + 1, statusLabel: appealStatusLabel(a.status) }));
}

/** `yyyy-MM-dd` in India time, `days` from today (for the response window's default dates). */
export function istDate(days = 0, now: Date = new Date()): string {
  const ist = new Date(now.getTime() + 5.5 * 60 * 60 * 1000 + days * 24 * 60 * 60 * 1000);
  return ist.toISOString().slice(0, 10);
}

/** The window's own checks before it is sent (the backend checks them again): both dates, start <= end, at most 15 days. */
export function windowError(start: string, end: string): string | null {
  if (!start || !end) return 'Choose the start and end dates.';
  if (start > end) return 'The end date must be on or after the start date.';
  const days = Math.round((Date.parse(end) - Date.parse(start)) / 86_400_000) + 1;
  if (days > 15) return 'The response window can be at most 15 days.';
  return null;
}

/** "12345" bytes -> "12.1 KB". */
export function fileSize(bytes: number | null | undefined): string {
  const n = Number(bytes ?? 0);
  if (!Number.isFinite(n) || n <= 0) return '';
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}
