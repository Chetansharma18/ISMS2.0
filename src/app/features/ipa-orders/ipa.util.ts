import type { BadgeVariant } from '../../shared';
import type { IpaBudget, IpaContent, IpaLine, IpaLineRequest, IpaStatus } from './ipa.models';

export const IPA_STATUS_BADGE: Record<IpaStatus, BadgeVariant> = {
  Draft: 'neutral',
  Signed: 'info',
  Published: 'success',
  Discarded: 'danger'
};

/**
 * A course row as edited on screen (numbers may be left empty while typing). C, H and days are shown as the server last
 * filled them from Finance Master; changing the course, R/NR or R.Cat clears them until the next save.
 */
export interface IpaLineForm {
  key: number;
  districtId: number | null;
  sectorId: number | null;
  courseId: number | null;
  courseName: string;
  courseCode: string;
  courseCategory: string;
  durationDays: number | null;
  durationHours: number | null;
  ojtHours: number | null;
  hoursLabel: string;
  minEducation: string;
  residential: string;
  residentialCategory: string;
  costC: number | null;
  costH: number | null;
  traineesPerBatch: number | null;
  cycles: number | null;
}

let nextKey = 1;

export function toLineForm(l: IpaLine): IpaLineForm {
  return {
    key: nextKey++,
    districtId: l.districtId, sectorId: l.sectorId, courseId: l.courseId, courseName: l.courseName ?? '', courseCode: l.courseCode ?? '',
    courseCategory: l.courseCategory ?? '', durationDays: l.durationDays, durationHours: l.durationHours, ojtHours: l.ojtHours, hoursLabel: l.hoursLabel ?? '',
    minEducation: l.minEducation ?? '', residential: l.residential ?? '', residentialCategory: l.residentialCategory ?? '',
    costC: l.costC || null, costH: l.costH, traineesPerBatch: l.traineesPerBatch, cycles: l.cycles
  };
}

/** A new row, in the district and sector of the row above (or empty), one full batch. */
export function newLineForm(after?: IpaLineForm, batchSize = 30): IpaLineForm {
  return {
    key: nextKey++, districtId: after?.districtId ?? null, sectorId: after?.sectorId ?? null, courseId: after?.courseId ?? null,
    courseName: after?.courseName ?? '', courseCode: after?.courseCode ?? '', courseCategory: after?.courseCategory ?? '', durationDays: null,
    durationHours: after?.durationHours ?? null, ojtHours: after?.ojtHours ?? null, hoursLabel: after?.hoursLabel ?? '', minEducation: '',
    residential: 'NR', residentialCategory: '', costC: null, costH: null, traineesPerBatch: batchSize, cycles: 1
  };
}

/** The course, R/NR or R.Cat changed: the fees and days come back from Finance Master on the next save. */
export function clearFees(l: IpaLineForm): void {
  l.costC = null;
  l.costH = null;
  l.durationDays = null;
}

const n = (v: number | null | undefined): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const s = (v: string): string | null => (v.trim() ? v.trim() : null);

export function lineTarget(l: IpaLineForm): number {
  return n(l.traineesPerBatch) * n(l.cycles);
}

export function lineCostPerTrainee(l: IpaLineForm): number {
  return n(l.costC) + n(l.costH);
}

export function lineCostPerBatch(l: IpaLineForm): number {
  return lineCostPerTrainee(l) * n(l.traineesPerBatch);
}

export function lineBudget(l: IpaLineForm): number {
  return lineCostPerBatch(l) * n(l.cycles);
}

export function totals(lines: IpaLineForm[]): { target: number; trainees: number; cycles: number; costPerBatch: number; budget: number } {
  return lines.reduce(
    (t, l) => ({
      target: t.target + lineTarget(l), trainees: t.trainees + n(l.traineesPerBatch), cycles: t.cycles + n(l.cycles),
      costPerBatch: t.costPerBatch + lineCostPerBatch(l), budget: t.budget + lineBudget(l)
    }),
    { target: 0, trainees: 0, cycles: 0, costPerBatch: 0, budget: 0 }
  );
}

/** What is sent for a row: C, H and days are never sent (the server takes them from Finance Master). */
export function toLineRequest(l: IpaLineForm): IpaLineRequest {
  const residential = s(l.residential)?.toUpperCase() ?? null;
  return {
    districtId: l.districtId, sectorId: l.sectorId, courseId: l.courseId, courseName: s(l.courseName), courseCode: s(l.courseCode),
    courseCategory: s(l.courseCategory), durationDays: null, durationHours: l.durationHours, ojtHours: l.ojtHours, minEducation: s(l.minEducation),
    residential, residentialCategory: residential === 'R' ? s(l.residentialCategory)?.toUpperCase() ?? null : null, costC: null, costH: null,
    traineesPerBatch: n(l.traineesPerBatch), cycles: n(l.cycles)
  };
}

/** The trainees per batch of a row: its course's (Course Finance), else the default. */
export type BatchSizeOf = (line: Pick<IpaLineForm, 'courseId'>) => number;

/** A row's batch size from the IPA's budget block: `courseBatchSizes` per priced course, else `batchSize` (30). */
export function batchSizeLookup(budget: Pick<IpaBudget, 'batchSize' | 'courseBatchSizes'> | null | undefined): BatchSizeOf {
  return l => (l.courseId !== null && budget?.courseBatchSizes?.[String(l.courseId)]) || budget?.batchSize || 30;
}

/** Rows above their course's batch size, and short batches that are not the last row (the backend refuses to sign either). */
export function batchProblems(lines: IpaLineForm[], batchSize: number | BatchSizeOf): string[] {
  const sizeOf: BatchSizeOf = typeof batchSize === 'number' ? () => batchSize : batchSize;
  const problems: string[] = [];
  const over = lines.map((l, i) => ({ l, i })).filter(x => n(x.l.traineesPerBatch) > sizeOf(x.l)).map(x => x.i + 1);
  if (over.length) problems.push(`Row(s) ${over.join(', ')} have more trainees than the course's trainees per batch.`);
  const short = lines.map((l, i) => ({ t: n(l.traineesPerBatch), i, size: sizeOf(l) })).filter(x => x.t > 0 && x.t < x.size);
  if (short.length > 1 || (short.length === 1 && short[0].i !== lines.length - 1)) {
    problems.push("Only the last row may be a short batch (fewer trainees than its course's trainees per batch).");
  }
  return problems;
}

/** The IPA text as edited on screen: strings instead of nulls, lists always present. */
export type IpaContentForm = { [K in keyof IpaContent]: K extends 'terms' | 'copyTo' | 'footerLines' ? string[] : string };

const TEXT_KEYS = [
  'headerTitle', 'headerSubtitle', 'headerAddress', 'fileNo', 'dated', 'recipientName', 'recipientAddress1', 'recipientAddress2', 'recipientSar',
  'reference', 'subject', 'preamble', 'piaName', 'sdcAddress', 'qualificationNote', 'qualificationTitle', 'qualificationText',
  'signatoryTitle', 'signatorySub'
] as const;

export function toContentForm(c: IpaContent): IpaContentForm {
  const form = { terms: [...(c.terms ?? [])], copyTo: [...(c.copyTo ?? [])], footerLines: [...(c.footerLines ?? [])] } as IpaContentForm;
  for (const key of TEXT_KEYS) form[key] = c[key] ?? '';
  return form;
}

export function toContent(f: IpaContentForm): IpaContent {
  const clean = (list: string[]): string[] => list.map(t => t.trim()).filter(Boolean);
  const content = { terms: clean(f.terms), copyTo: clean(f.copyTo), footerLines: clean(f.footerLines) } as IpaContent;
  for (const key of TEXT_KEYS) content[key] = s(f[key]);
  return content;
}

export function contentChanged(form: IpaContentForm, saved: IpaContent): boolean {
  return JSON.stringify(toContent(form)) !== JSON.stringify(toContent(toContentForm(saved)));
}

export function linesChanged(form: IpaLineForm[], saved: IpaLine[]): boolean {
  return JSON.stringify(form.map(toLineRequest)) !== JSON.stringify(saved.map(l => toLineRequest(toLineForm(l))));
}

/** "12,34,567" (Indian grouping, no decimals for whole amounts). */
export function inr(value: number): string {
  return value.toLocaleString('en-IN', { maximumFractionDigits: 2 });
}
