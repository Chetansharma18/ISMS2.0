/*
 * Live preview of the MoU text (backend MouContent), as the PDF lays it out: title, subtitle, opening paragraphs,
 * lettered recitals, the line before the articles, articles with numbered clauses / headings, and the closing.
 * Texts may hold placeholders ({scheme}, {eoiRef} ... filled in when printed), blanks written by hand on the stamp
 * paper ({blank}, {blankShort}, {blankLong}) and **bold** parts.
 */

/** One piece of a line: plain text, bold text, a filled-in placeholder, an unknown placeholder, or a blank. */
export interface PreviewSegment {
  kind: 'text' | 'bold' | 'value' | 'placeholder' | 'blank';
  text: string;
  /** blank: how wide the line to write on is. */
  width?: 'short' | 'normal' | 'long';
}

export interface PreviewParagraph {
  segments: PreviewSegment[];
  align: 'justify' | 'center';
  bold: boolean;
}

export interface PreviewRecital {
  letter: string;
  segments: PreviewSegment[];
}

export interface PreviewClause {
  no: string;
  segments: PreviewSegment[];
  heading: boolean;
  /** 1 to 3: the indent. */
  level: number;
}

export interface PreviewArticle {
  title: PreviewSegment[];
  clauses: PreviewClause[];
}

export interface MouPreview {
  title: PreviewSegment[];
  subtitle: PreviewSegment[];
  opening: PreviewParagraph[];
  recitalsTitle: PreviewSegment[];
  recitals: PreviewRecital[];
  agreeLine: PreviewSegment[];
  articles: PreviewArticle[];
  closing: PreviewSegment[];
}

/** Values known on the screen for the placeholders (others show as {name}, highlighted). */
export type PlaceholderValues = Partial<Record<string, string>>;

const BLANK_WIDTH: Record<string, PreviewSegment['width']> = { blankShort: 'short', blank: 'normal', blankLong: 'long' };

const str = (v: unknown): string => (typeof v === 'string' ? v : v === null || v === undefined ? '' : String(v));
const list = (v: unknown): Record<string, unknown>[] =>
  Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => !!x && typeof x === 'object') : [];

/** "made on {blankShort} day of {blank}, **{scheme}**" -> text, blank, text, blank, text, bold value. */
export function segmentsOf(text: string, values: PlaceholderValues = {}): PreviewSegment[] {
  const out: PreviewSegment[] = [];
  // **bold** parts first; inside each part, {placeholders}.
  const parts = text.split(/(\*\*[^*]+\*\*)/g).filter(p => p.length > 0);
  for (const part of parts) {
    const bold = part.startsWith('**') && part.endsWith('**') && part.length > 4;
    const body = bold ? part.slice(2, -2) : part;
    for (const piece of body.split(/(\{[A-Za-z]+\})/g).filter(p => p.length > 0)) {
      const m = /^\{([A-Za-z]+)\}$/.exec(piece);
      if (!m) {
        out.push({ kind: bold ? 'bold' : 'text', text: piece });
      } else if (m[1] in BLANK_WIDTH) {
        out.push({ kind: 'blank', text: '', width: BLANK_WIDTH[m[1]] });
      } else if (values[m[1]]) {
        out.push({ kind: 'value', text: values[m[1]]! });
      } else {
        out.push({ kind: 'placeholder', text: piece });
      }
    }
  }
  return out;
}

/** The MoU text (as the form edits it) in display form. Missing parts are empty. */
export function mouPreview(content: Record<string, unknown> | null | undefined, values: PlaceholderValues = {}): MouPreview {
  const c = content ?? {};
  const seg = (v: unknown) => segmentsOf(str(v).trim(), values);
  return {
    title: seg(c['title']),
    subtitle: seg(c['subtitle']),
    opening: list(c['opening'])
      .filter(p => str(p['text']).trim())
      .map(p => ({ segments: seg(p['text']), align: p['align'] === 'center' ? 'center' : 'justify', bold: p['bold'] === true })),
    recitalsTitle: seg(c['recitalsTitle']),
    recitals: list(c['recitals'])
      .filter(r => str(r['text']).trim())
      .map((r, i) => ({ letter: str(r['letter']).trim() || String.fromCharCode(65 + (i % 26)), segments: seg(r['text']) })),
    agreeLine: seg(c['agreeLine']),
    articles: list(c['articles'])
      .filter(a => str(a['title']).trim() || list(a['items']).length > 0)
      .map(a => ({
        title: seg(a['title']),
        clauses: list(a['items'])
          .filter(x => str(x['text']).trim())
          .map(x => ({
            no: str(x['no']).trim(),
            segments: seg(x['text']),
            heading: x['kind'] === 'heading',
            level: Math.min(3, Math.max(1, Number(x['level']) || 2))
          }))
      })),
    closing: seg(c['closing'])
  };
}

/** True when the preview has nothing to show yet. */
export function isEmptyPreview(p: MouPreview): boolean {
  return !p.title.length && !p.subtitle.length && !p.opening.length && !p.recitals.length && !p.articles.length && !p.closing.length;
}
