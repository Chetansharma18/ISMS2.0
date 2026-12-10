import type { BadgeVariant } from '../../shared';
import type { SanctionContent, SanctionLine, SanctionLineRequest, SanctionOrderChanges, SanctionStatus } from './sanction-orders.models';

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
  content: 'Text, signer or budget reason saved',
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

/** One target line as edited in the table: dropdowns hold ids as strings, numbers are typed as text. */
export interface LineForm {
  id: number | null;
  applicationId: number;
  applicationNo: string;
  agencyName: string;
  grade: string | null;
  districtId: string;
  sectorId: string;
  target: string;
  amount: string;
  category: string;
}

export function toLineForm(line: SanctionLine): LineForm {
  return {
    id: line.id,
    applicationId: line.applicationId,
    applicationNo: line.applicationNo,
    agencyName: line.agencyName,
    grade: line.grade,
    districtId: line.districtId === null ? '' : String(line.districtId),
    sectorId: line.sectorId === null ? '' : String(line.sectorId),
    target: line.target === null ? '' : String(line.target),
    amount: line.amount === null ? '' : String(line.amount),
    category: line.category ?? ''
  };
}

/** True when the form differs from the saved line. */
export function lineChanged(form: LineForm, saved: SanctionLine | undefined): boolean {
  if (!saved) return true;
  const original = toLineForm(saved);
  return (['districtId', 'sectorId', 'target', 'amount', 'category'] as const).some(k => form[k].trim() !== original[k].trim());
}

/** The request for a line, or the reason it cannot be sent. Empty district / sector / target are allowed on a draft. */
export function toLineRequest(form: LineForm): { request: SanctionLineRequest } | { error: string } {
  const target = form.target.trim();
  const amount = form.amount.replace(/,/g, '').trim();
  let targetValue: number | null = null;
  if (target) {
    if (!/^\d+$/.test(target) || Number(target) < 1) return { error: `${form.applicationNo}: the target must be a whole number of 1 or more.` };
    targetValue = Number(target);
  }
  let amountValue: number | null = null;
  if (amount) {
    const n = Number(amount);
    if (!Number.isFinite(n) || n < 0) return { error: `${form.applicationNo}: the amount must be zero or more.` };
    amountValue = Math.round(n * 100) / 100;
  }
  const category = form.category.trim();
  if (category.length > 100) return { error: `${form.applicationNo}: the category can be at most 100 characters.` };
  return {
    request: {
      applicationId: form.applicationId,
      districtId: form.districtId ? Number(form.districtId) : null,
      sectorId: form.sectorId ? Number(form.sectorId) : null,
      target: targetValue,
      amount: amountValue,
      category: category || null
    }
  };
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
  if (c.totalAmountBefore !== c.totalAmountAfter) out.push(`Total amount Rs. ${formatAmount(c.totalAmountBefore)} → Rs. ${formatAmount(c.totalAmountAfter)}.`);
  if (c.agenciesAdded.length) out.push(`Agencies added: ${c.agenciesAdded.join(', ')}.`);
  if (c.agenciesRemoved.length) out.push(`Agencies removed: ${c.agenciesRemoved.join(', ')}.`);
  for (const l of c.linesAdded) out.push(`Line added: ${l.applicationNo}, ${l.district} / ${l.sector}, target ${formatCount(l.target)}.`);
  for (const l of c.linesRemoved) out.push(`Line removed: ${l.applicationNo}, ${l.district} / ${l.sector} (was ${formatCount(l.target)}).`);
  for (const l of c.linesChanged) {
    const parts: string[] = [];
    if (l.targetBefore !== l.targetAfter) parts.push(`target ${formatCount(l.targetBefore)} → ${formatCount(l.targetAfter)}`);
    if (l.amountBefore !== l.amountAfter) parts.push(`amount ${formatAmount(l.amountBefore) || '-'} → ${formatAmount(l.amountAfter) || '-'}`);
    if (l.categoryBefore !== l.categoryAfter) parts.push(`category ${l.categoryBefore || '-'} → ${l.categoryAfter || '-'}`);
    out.push(`Line changed: ${l.applicationNo}, ${l.district} / ${l.sector}: ${parts.join(', ')}.`);
  }
  if (c.textChanged.length) out.push(`Text changed: ${c.textChanged.join(', ')}.`);
  return out;
}
/** File name for a downloaded sanction order: "SAN/RSLDC/EOI/X/01" -> "Sanction-Order-SAN-RSLDC-EOI-X-01.pdf". */
export function sanctionFileName(orderNo: string | null | undefined): string {
  const clean = (orderNo ?? '').replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^-+|-+$/g, '');
  return `Sanction-Order${clean ? `-${clean}` : ''}.pdf`;
}