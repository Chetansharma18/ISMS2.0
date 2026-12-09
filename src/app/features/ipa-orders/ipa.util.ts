import type { BadgeVariant } from '../../shared';
import type { IpaContent, IpaLine, IpaLineRequest, IpaStatus } from './ipa.models';

export const IPA_STATUS_BADGE: Record<IpaStatus, BadgeVariant> = {
  Draft: 'neutral',
  Signed: 'info',
  Published: 'success',
  Discarded: 'danger'
};

/** A course row as edited on screen (numbers may be left empty while typing). */
export interface IpaLineForm {
  key: number;
  districtId: number | null;
  sectorId: number | null;
  courseId: number | null;
  courseName: string;
  courseCode: string;
  durationDays: number | null;
  durationHours: number | null;
  ojt: string;
  minEducation: string;
  minAge: string;
  residential: string;
  residentialCategory: string;
  costC: number | null;
  costH: number | null;
  toolkit: string;
  traineesPerBatch: number | null;
  cycles: number | null;
  perDayHours: number | null;
}

let nextKey = 1;

export function toLineForm(l: IpaLine): IpaLineForm {
  return {
    key: nextKey++,
    districtId: l.districtId, sectorId: l.sectorId, courseId: l.courseId, courseName: l.courseName ?? '', courseCode: l.courseCode ?? '',
    durationDays: l.durationDays, durationHours: l.durationHours, ojt: l.ojt ?? '', minEducation: l.minEducation ?? '', minAge: l.minAge ?? '',
    residential: l.residential ?? '', residentialCategory: l.residentialCategory ?? '', costC: l.costC, costH: l.costH, toolkit: l.toolkit ?? '',
    traineesPerBatch: l.traineesPerBatch, cycles: l.cycles, perDayHours: l.perDayHours
  };
}

/** A new row, in the district and sector of the row above (or empty). */
export function newLineForm(after?: IpaLineForm): IpaLineForm {
  return {
    key: nextKey++, districtId: after?.districtId ?? null, sectorId: after?.sectorId ?? null, courseId: null, courseName: '', courseCode: '',
    durationDays: null, durationHours: null, ojt: 'No', minEducation: '', minAge: '', residential: 'NR', residentialCategory: 'NA',
    costC: null, costH: 0, toolkit: 'NA', traineesPerBatch: null, cycles: 1, perDayHours: null
  };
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

export function toLineRequest(l: IpaLineForm): IpaLineRequest {
  return {
    districtId: l.districtId, sectorId: l.sectorId, courseId: l.courseId, courseName: s(l.courseName), courseCode: s(l.courseCode),
    durationDays: l.durationDays, durationHours: l.durationHours, ojt: s(l.ojt), minEducation: s(l.minEducation), minAge: s(l.minAge),
    residential: s(l.residential), residentialCategory: s(l.residentialCategory), costC: n(l.costC), costH: n(l.costH), toolkit: s(l.toolkit),
    traineesPerBatch: n(l.traineesPerBatch), cycles: n(l.cycles), perDayHours: l.perDayHours
  };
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
