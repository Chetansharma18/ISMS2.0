import type { BadgeVariant } from '../../shared';
import type { MouArticle, MouClause, MouContent, MouParagraph, MouRecital, MouStatus } from './mou.models';

export const MOU_STATUS_BADGE: Record<MouStatus, BadgeVariant> = {
  Pending: 'neutral',
  Uploaded: 'submitted',
  Accepted: 'success',
  Rejected: 'returned'
};

/** What the status means to the agency. */
export function myMouStatusText(status: MouStatus, canDownload: boolean, withdrawn: boolean): string {
  if (withdrawn) return 'You have withdrawn from this EOI.';
  if (!canDownload) return 'The department has not published the MoU yet.';
  switch (status) {
    case 'Pending': return 'Download the MoU, print it on stamp paper, sign it at the department and upload the signed copy.';
    case 'Uploaded': return 'Uploaded. The department is checking it.';
    case 'Rejected': return 'Returned by the department. Upload the corrected signed MoU.';
    case 'Accepted': return 'Accepted. The In-Principal Approval follows on the IPA page.';
  }
}

/** The MoU text as edited on screen: every field a string, every list an array. */
export interface MouContentForm {
  title: string;
  subtitle: string;
  opening: MouParagraph[];
  recitalsTitle: string;
  recitals: MouRecital[];
  agreeLine: string;
  articles: MouArticle[];
  closing: string;
}

export function toMouForm(c: MouContent): MouContentForm {
  return {
    title: c.title ?? '',
    subtitle: c.subtitle ?? '',
    opening: (c.opening ?? []).map(p => ({ text: p.text, align: p.align === 'center' ? 'center' : 'justify', bold: !!p.bold })),
    recitalsTitle: c.recitalsTitle ?? '',
    recitals: (c.recitals ?? []).map(r => ({ ...r })),
    agreeLine: c.agreeLine ?? '',
    articles: (c.articles ?? []).map(a => ({ title: a.title, items: a.items.map(i => ({ ...i })) })),
    closing: c.closing ?? ''
  };
}

const blankToNull = (s: string): string | null => (s.trim() ? s.trim() : null);

/** The text to save: trimmed, empty items left out, recitals lettered A, B, C ... */
export function toMouContent(f: MouContentForm): MouContent {
  return {
    title: blankToNull(f.title),
    subtitle: blankToNull(f.subtitle),
    opening: f.opening.filter(p => p.text.trim()).map(p => ({ ...p, text: p.text.trim() })),
    recitalsTitle: blankToNull(f.recitalsTitle),
    recitals: f.recitals.filter(r => r.text.trim()).map((r, i) => ({ letter: String.fromCharCode(65 + (i % 26)), text: r.text.trim() })),
    agreeLine: blankToNull(f.agreeLine),
    articles: f.articles
      .map(a => ({ title: a.title.trim(), items: a.items.filter(i => i.text.trim()).map(i => ({ ...i, no: i.no?.trim() || null, text: i.text.trim() })) }))
      .filter(a => a.title || a.items.length),
    closing: blankToNull(f.closing)
  };
}

export function mouContentChanged(form: MouContentForm, saved: MouContent): boolean {
  return JSON.stringify(toMouContent(form)) !== JSON.stringify(toMouContent(toMouForm(saved)));
}

/** A new clause after the last one of the article, numbered from it (2.1.17 -> 2.1.18). */
export function nextClause(article: MouArticle): MouClause {
  const last = [...article.items].reverse().find(i => i.no);
  const no = last?.no ? last.no.replace(/(\d+)$/, n => String(Number(n) + 1)) : null;
  return { no, text: '', kind: 'clause', level: last?.level ?? 2 };
}
