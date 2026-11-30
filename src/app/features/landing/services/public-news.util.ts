import { toPaginated } from '../../../core/http/response-adapter';

/** One item of GET /api/news (NewsDto). attachmentUrl: `/api/media/news/...?token=...` (valid for an hour) or null. */
export interface NewsDto {
  id: number;
  title: string;
  content: string | null;
  attachmentUrl: string | null;
  createdAt: string;
  status?: boolean;
}

/** A news item as the landing page shows it. */
export interface PublicNewsItem {
  id: string;
  /** "01 Dec, 2026" */
  date: string;
  title: string;
  content: string;
  /** API path of the PDF (without the API base), or null when the item has no attachment. */
  attachmentPath: string | null;
  fileName: string;
  lang: 'hi' | 'en';
  /** A published EOI result order (Empanelment / Rejection). */
  isResultOrder: boolean;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** UTC timestamp from the backend -> "01 Dec, 2026" in the browser's time ('' when invalid). */
export function newsDate(value: string | null | undefined): string {
  if (!value) return '';
  const d = new Date(/[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`);
  if (Number.isNaN(d.getTime())) return '';
  return `${String(d.getDate()).padStart(2, '0')} ${MONTHS[d.getMonth()]}, ${d.getFullYear()}`;
}

/** Text written in Devanagari is Hindi; everything else English. */
export function newsLang(text: string): 'hi' | 'en' {
  return /[\u0900-\u097F]/.test(text) ? 'hi' : 'en';
}

/** `/api/media/news/x.pdf?token=t` -> `/media/news/x.pdf?token=t` (the HTTP layer adds the API base). */
export function attachmentPathOf(url: string | null | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  return trimmed.replace(/^\/?api(?=\/)/i, '');
}

function fileNameOf(path: string | null, id: number): string {
  if (!path) return `news-${id}.pdf`;
  const name = decodeURIComponent(path.split('?')[0].split('/').pop() ?? '');
  // Stored names start with "<guid>_": drop it for the download.
  return name.replace(/^[0-9a-f]{32}_|^[0-9a-f-]{36}_/i, '') || `news-${id}.pdf`;
}

export function toPublicNews(dto: NewsDto): PublicNewsItem {
  const path = attachmentPathOf(dto.attachmentUrl);
  const title = (dto.title ?? '').trim();
  return {
    id: `news-${dto.id}`,
    date: newsDate(dto.createdAt),
    title,
    content: (dto.content ?? '').trim(),
    attachmentPath: path,
    fileName: fileNameOf(path, dto.id),
    lang: newsLang(title),
    isResultOrder: /\b(Empanelment|Rejection) Order\b/i.test(title)
  };
}

/** The active items of a GET /api/news answer, newest first, whatever its envelope. */
export function publicNewsFrom(res: unknown): PublicNewsItem[] {
  return toPaginated<NewsDto>(res)
    .items.filter(n => n && n.status !== false && (n.title ?? '').trim())
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    .map(toPublicNews);
}
