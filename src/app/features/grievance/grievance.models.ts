import type { BadgeVariant } from '../../shared/components/table/table.types';

/** Shapes of /api/grievances (backend Features/Grievances/GrievanceDtos.cs). */

export interface GrievanceOption {
  value: string;
  label: string;
}

export interface GrievanceOptions {
  schemes: { id: number; name: string }[];
  issueTypes: GrievanceOption[];
  statuses: GrievanceOption[];
  priorities: GrievanceOption[];
  attachment: { extensions: string[]; maxSizeMb: number };
  maxTitle: number;
  maxDescription: number;
  maxComment: number;
  minComment: number;
  canManage: boolean;
}

export interface GrievanceListItem {
  id: number;
  ticketNo: string;
  schemeId: number | null;
  schemeName: string | null;
  issueType: string;
  title: string;
  description: string;
  status: string;
  statusLabel: string;
  priority: string | null;
  raisedByName: string;
  assignedToName: string | null;
  attachmentName: string | null;
  createdAt: string;
  updatedAt: string | null;
}

export interface GrievancePage {
  items: GrievanceListItem[];
  page: number;
  pageSize: number;
  totalCount: number;
  byStatus: Record<string, number>;
}

export interface GrievanceHistory {
  id: number;
  action: string;
  actionLabel: string;
  fromStatus: string | null;
  toStatus: string;
  toStatusLabel: string;
  comment: string | null;
  isInternal: boolean;
  byRaiser: boolean;
  byName: string;
  toName: string | null;
  createdAt: string;
}

/** The steps the caller may take now (decided by the backend). */
export interface GrievanceCaps {
  addInfo: boolean;
  reopen: boolean;
  close: boolean;
  assign: boolean;
  reply: boolean;
  resolve: boolean;
}

export interface GrievanceDetail extends Omit<GrievanceListItem, 'raisedByName' | 'assignedToName'> {
  raisedByName: string;
  raisedBySsoId: string | null;
  assignedToName: string | null;
  assignedToSsoId: string | null;
  assignedAt: string | null;
  attachmentSize: number | null;
  resolvedAt: string | null;
  closedAt: string | null;
  history: GrievanceHistory[];
  actions: GrievanceCaps;
  concurrencyStamp: string;
}

export interface GrievanceOfficer {
  ssoId: string;
  name: string;
  designation: string | null;
  openTickets: number;
}

/** The step a dialog is for. */
export type GrievanceStep = 'addInfo' | 'reopen' | 'close' | 'assign' | 'reply' | 'resolve';

const STATUS_BADGE: Record<string, BadgeVariant> = {
  Open: 'info',
  InProgress: 'warning',
  Resolved: 'success',
  Closed: 'neutral'
};

export function grievanceStatusVariant(status: string | null | undefined): BadgeVariant {
  return (status && STATUS_BADGE[status]) || 'neutral';
}

/** The status filter tabs: "All" and one per status, with the counts of the current list. */
export function grievanceStatusTabs(statuses: GrievanceOption[], byStatus: Record<string, number> | undefined) {
  const counts = byStatus ?? {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);
  return [{ id: 'All', label: 'All', count: total }, ...statuses.map(s => ({ id: s.value, label: s.label, count: counts[s.value] ?? 0 }))];
}

/** Query params of a list: only the filters that are set. */
export function grievanceListParams(filters: Record<string, string | number | null | undefined>): Record<string, string | number> {
  const params: Record<string, string | number> = {};
  for (const [key, value] of Object.entries(filters)) {
    if (value === null || value === undefined) continue;
    if (typeof value === 'string' && (value.trim() === '' || value === 'All')) continue;
    params[key] = typeof value === 'string' ? value.trim() : value;
  }
  return params;
}

/** "1.2 MB", "340 KB" */
export function fileSizeLabel(bytes: number | null | undefined): string {
  if (!bytes) return '';
  return bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/** The checks the backend also makes on a picked file: extension and size. Empty when the file is fine. */
export function attachmentProblem(file: File, rules: GrievanceOptions['attachment'] | undefined): string {
  if (!rules) return '';
  const ext = file.name.includes('.') ? file.name.slice(file.name.lastIndexOf('.')).toLowerCase() : '';
  if (!rules.extensions.includes(ext)) return `Only ${rules.extensions.join(', ').toUpperCase()} files are allowed.`;
  if (file.size > rules.maxSizeMb * 1024 * 1024) return `The file is larger than ${rules.maxSizeMb} MB.`;
  return '';
}
