import type { BadgeVariant } from '../../shared';
import type {
  SanctionCandidate, SanctionContent, SanctionFormField, SanctionFormSchema, SanctionLine, SanctionLineRequest, SanctionOrderChanges, SanctionStatus
} from './sanction-orders.models';

export const SANCTION_STATUS_VARIANT: Record<SanctionStatus, BadgeVariant> = {
  Draft: 'warning',
  Signed: 'info',
  Released: 'success',
  Cancelled: 'danger',
  Discarded: 'neutral'
};

export const SANCTION_STATUSES: readonly SanctionStatus[] = ['Draft', 'Signed', 'Released', 'Cancelled', 'Discarded'];

/** Timeline verbs of the backend, as shown to the user. */
const TIMELINE_LABELS: Record<string, string> = {
  open: 'Opened',
  'line-add': 'Target line added',
  'line-edit': 'Target line changed',
  'line-delete': 'Target line deleted',
  exclude: 'Agency left out',
  include: 'Agency brought back',
  content: 'Text, signer or financial year saved',
  generate: 'Draft PDF generated',
  discard: 'Discarded',
  esign: 'E-signed',
  publish: 'Released to the agencies',
  cancel: 'Cancelled'
};

export function timelineLabel(action: string): string {
  return TIMELINE_LABELS[action] ?? action;
}

/** Indian digit grouping: 1234567.5 -> "12,34,567.50"; null -> "". */
export function formatAmount(value: number | null | undefined): string {
  if (value === null || value === undefined) return '';
  return value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

export function formatCount(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : value.toLocaleString('en-IN');
}

/** "05/10/2026, 11:30" in India time; "" for no date. */
export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
}

/** Seconds from `now` until `iso` (0 when past or missing). */
export function secondsUntil(iso: string | null | undefined, now: number): number {
  if (!iso) return 0;
  const t = new Date(iso).getTime();
  return Number.isNaN(t) ? 0 : Math.max(0, Math.ceil((t - now) / 1000));
}

// ------------------------------------------------------------------ target lines

/**
 * One agency's row as edited in the targets table: dropdowns hold ids as strings, the target is typed as text.
 * `id` is null for a row fetched by Application No. that is not on the order yet.
 */
export interface LineForm {
  id: number | null;
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  grade: string | null;
  /** "120 - 100" (Max - Min) of the grade, when the scheme sets one. */
  gradeRange: string | null;
  minTarget: number | null;
  maxTarget: number | null;
  districtId: string;
  sectorIds: string[];
  target: string;
}

const idText = (id: number | null | undefined): string => (id === null || id === undefined ? '' : String(id));

export function toLineForm(line: SanctionLine): LineForm {
  return {
    id: line.id,
    applicationId: line.applicationId,
    applicationNo: line.applicationNo,
    agencyName: line.agencyName,
    grade: line.grade,
    gradeRange: line.gradeRange,
    minTarget: line.gradeMinTarget,
    maxTarget: line.gradeMaxTarget,
    districtId: idText(line.districtId),
    sectorIds: (line.sectors ?? []).map(s => String(s.id)),
    target: line.target === null ? '' : String(line.target)
  };
}

const numberOrNull = (value: number | null | undefined): number | null => (typeof value === 'number' && Number.isFinite(value) ? value : null);

/**
 * A new row for an agency fetched by Application No.: the backend's row form (GET .../lines/form) already holds the
 * values the empanelment order gives it (district and sectors from its EOI form, else its OTR; target = its grade's Max
 * Range) as each field's `placeholder`, and the target's limits as `min` / `max`.
 */
export function lineFormFromSchema(candidate: SanctionCandidate, schema: SanctionFormSchema): LineForm {
  const field = (key: string): SanctionFormField | undefined => schema.fields.find(f => f.key === key);
  const target = field('target');
  const hint = target?.hint ?? '';
  return {
    id: null,
    applicationId: candidate.applicationId,
    applicationNo: candidate.applicationNo,
    agencyName: candidate.agencyName,
    grade: candidate.grade,
    // The hint reads "Grade A (120 - 100): by default the Max Range."
    gradeRange: /\(([^)]+)\)/.exec(hint)?.[1] ?? null,
    minTarget: numberOrNull(target?.min),
    maxTarget: numberOrNull(target?.max),
    districtId: (field('districtId')?.placeholder ?? '').trim(),
    sectorIds: (field('sectorIds')?.placeholder ?? '').split(',').map(s => s.trim()).filter(Boolean),
    target: (target?.placeholder ?? '').trim()
  };
}

/** True when the form differs from the saved row. */
export function lineChanged(form: LineForm, saved: SanctionLine | undefined): boolean {
  if (!saved) return true;
  const original = toLineForm(saved);
  return form.districtId !== original.districtId || form.target.trim() !== original.target || form.sectorIds.join(',') !== original.sectorIds.join(',');
}

/**
 * The request for a row, or the reason it cannot be sent. The district, at least one sector and a whole-number target
 * within the grade's range are needed (the backend checks the same and refuses the e-sign without them).
 */
export function toLineRequest(form: LineForm): { request: SanctionLineRequest } | { error: string } {
  const who = form.applicationNo || 'This row';
  if (!form.districtId) return { error: `${who}: choose the sanction district.` };
  if (form.sectorIds.length === 0) return { error: `${who}: choose at least one sanction sector.` };
  const target = form.target.replace(/,/g, '').trim();
  if (!/^\d+$/.test(target) || Number(target) < 1) return { error: `${who}: the sanction target must be a whole number of 1 or more.` };
  const value = Number(target);
  const min = form.minTarget ?? 1;
  const max = form.maxTarget;
  if (value < min || (max !== null && value > max)) {
    const range = max !== null ? `${formatCount(min)} to ${formatCount(max)}` : `at least ${formatCount(min)}`;
    return { error: `${who}: the target of grade ${form.grade ?? '-'} must be ${range}.` };
  }
  return {
    request: {
      applicationId: form.applicationId,
      districtId: Number(form.districtId),
      sectorIds: form.sectorIds.map(Number),
      target: value
    }
  };
}

/** "Application No. APP-1 ..." -> "APP-1": the key typed in the entry row, trimmed (the backend matches it case-insensitively). */
export function cleanApplicationKey(text: string): string {
  return text.trim().replace(/\s+/g, '');
}

// ------------------------------------------------------------------ text

/** The order text as edited on the sheet; lists are rows of `{ text }` so each row can be bound with ngModel. */
export interface ContentForm {
  headerTitle: string;
  headerSubtitle: string;
  headerAddress: string;
  fileNo: string;
  dated: string;
  title: string;
  subject: string;
  reference: string;
  preamble: string;
  terms: { text: string }[];
  copyTo: { text: string }[];
  /** Contact lines at the foot of the letter (edited in place by the footer block). */
  footerLines: string[];
  dispatchFileNo: string;
  dispatchDated: string;
  signatoryName: string;
  signatoryDesignation: string;
}

const TEXT_FIELDS = [
  'headerTitle', 'headerSubtitle', 'headerAddress', 'fileNo', 'dated', 'title', 'subject', 'reference', 'preamble',
  'dispatchFileNo', 'dispatchDated', 'signatoryName', 'signatoryDesignation'
] as const;

export function toContentForm(c: SanctionContent): ContentForm {
  const form = Object.fromEntries(TEXT_FIELDS.map(k => [k, c[k] ?? ''])) as Omit<ContentForm, 'terms' | 'copyTo' | 'footerLines'>;
  return { ...form, terms: (c.terms ?? []).map(text => ({ text })), copyTo: (c.copyTo ?? []).map(text => ({ text })), footerLines: [...(c.footerLines ?? [])] };
}

/** Trimmed text; empty fields are sent as null (the backend then prints its default for them). */
export function toContent(form: ContentForm): SanctionContent {
  const content: SanctionContent = {};
  for (const k of TEXT_FIELDS) content[k] = form[k].trim() || null;
  content.terms = form.terms.map(t => t.text.trim()).filter(Boolean);
  content.copyTo = form.copyTo.map(t => t.text.trim()).filter(Boolean);
  content.footerLines = form.footerLines.map(t => t.trim()).filter(Boolean);
  return content;
}

export function contentChanged(form: ContentForm, saved: SanctionContent): boolean {
  return JSON.stringify(toContent(form)) !== JSON.stringify(toContent(toContentForm(saved)));
}

/** "6.1." / "i." / "Note:" clauses are sub-points of the clause above (indented, as on the PDF). */
export function isSubClause(clause: string): boolean {
  return /^(\d+\.\d+\.|[ivx]+\.\s|Note:)/.test(clause);
}

// ------------------------------------------------------------------ history

/** One sentence per kind of change against the previous order of the EOI, for the history card. */
export function changeSummary(c: SanctionOrderChanges): string[] {
  const out: string[] = [];
  if (c.totalTargetBefore !== c.totalTargetAfter) out.push(`Total target ${formatCount(c.totalTargetBefore)} → ${formatCount(c.totalTargetAfter)}.`);
  if (c.agenciesAdded.length) out.push(`Agencies added: ${c.agenciesAdded.join(', ')}.`);
  if (c.agenciesRemoved.length) out.push(`Agencies removed: ${c.agenciesRemoved.join(', ')}.`);
  for (const l of c.linesAdded) out.push(`Row added: ${l.applicationNo}, ${l.district} / ${l.sectors || '-'}, target ${formatCount(l.target)}.`);
  for (const l of c.linesRemoved) out.push(`Row removed: ${l.applicationNo}, ${l.district} / ${l.sectors || '-'} (was ${formatCount(l.target)}).`);
  for (const l of c.linesChanged) {
    const parts: string[] = [];
    if (l.districtBefore !== l.districtAfter) parts.push(`district ${l.districtBefore || '-'} → ${l.districtAfter || '-'}`);
    if (l.sectorsBefore !== l.sectorsAfter) parts.push(`sectors ${l.sectorsBefore || '-'} → ${l.sectorsAfter || '-'}`);
    if (l.targetBefore !== l.targetAfter) parts.push(`target ${formatCount(l.targetBefore)} → ${formatCount(l.targetAfter)}`);
    out.push(`Row changed: ${l.applicationNo}: ${parts.join(', ')}.`);
  }
  if (c.textChanged.length) out.push(`Text changed: ${c.textChanged.join(', ')}.`);
  return out;
}
/** File name for a downloaded sanction order: "SAN/RSLDC/EOI/X/01" -> "Sanction-Order-SAN-RSLDC-EOI-X-01.pdf". */
export function sanctionFileName(orderNo: string | null | undefined): string {
  const clean = (orderNo ?? '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return `Sanction-Order${clean ? `-${clean}` : ''}.pdf`;
}