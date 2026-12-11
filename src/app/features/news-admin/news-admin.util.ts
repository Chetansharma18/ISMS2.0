import { toPaginated } from '../../core/http/response-adapter';
import type { AttachmentRef } from '../../core/services/attachment-opener.service';
import { formatDateTime } from '../../shared/utils/date.util';
import { moduleAttachment } from '../modules/table-module.util';

/** One item of GET /api/news (NewsDto). `attachmentType`: "pdf" (stored file), "url" (external link) or null. */
export interface AdminNewsDto {
  id: number;
  title: string;
  content: string | null;
  attachmentUrl: string | null;
  attachmentType?: 'pdf' | 'url' | null;
  createdAt: string;
  status?: boolean;
}

/** A row of the News table. */
export interface NewsRow {
  id: number;
  sNo: number;
  title: string;
  content: string;
  /** "01 Dec 2026, 11:30 AM" */
  postedOn: string;
  attachment: AttachmentRef | null;
  /** Shown on the public pages (landing ticker, Press Releases). */
  active: boolean;
  /** Posted automatically when an EOI's results were published. */
  isResultOrder: boolean;
}

const RESULT_ORDER_TITLE = /\b(Empanelment|Rejection) Order\b/i;

/** Backend timestamps are UTC without a zone. */
function utc(value: string | null | undefined): string | null {
  if (!value) return null;
  return /[zZ]|[+-]\d\d:\d\d$/.test(value) ? value : `${value}Z`;
}

export function toNewsRow(dto: AdminNewsDto, index: number): NewsRow {
  const title = (dto.title ?? '').trim();
  return {
    id: dto.id,
    sNo: index + 1,
    title,
    content: (dto.content ?? '').trim(),
    postedOn: formatDateTime(utc(dto.createdAt)) || '-',
    attachment: moduleAttachment(dto.attachmentUrl, dto.attachmentType),
    active: dto.status !== false,
    isResultOrder: RESULT_ORDER_TITLE.test(title)
  };
}

/** The rows of a GET /api/news answer, newest first. */
export function newsRowsFrom(res: unknown): NewsRow[] {
  return toPaginated<AdminNewsDto>(res)
    .items.filter(n => n && typeof n.id === 'number')
    .sort((a, b) => (b.createdAt ?? '').localeCompare(a.createdAt ?? ''))
    .map(toNewsRow);
}

export function filterNewsRows(rows: readonly NewsRow[], query: string, status: NewsStatusFilter): NewsRow[] {
  const q = query.trim().toLowerCase();
  return rows.filter(
    r =>
      (status === 'all' || (status === 'active') === r.active) &&
      (!q || r.title.toLowerCase().includes(q) || r.content.toLowerCase().includes(q))
  );
}

export type NewsStatusFilter = 'all' | 'active' | 'inactive';

// ---------------------------------------------------------------- the Add News form

/** The attachment of a new item: none, a PDF from the user's device, or a link. */
export type NewsAttachmentMode = 'none' | 'pdf' | 'url';

export interface NewsForm {
  title: string;
  content: string;
  mode: NewsAttachmentMode;
  file: File | null;
  link: string;
  active: boolean;
}

export const MAX_NEWS_TITLE = 300;
export const MAX_NEWS_PDF_MB = 5;

export function emptyNewsForm(): NewsForm {
  return { title: '', content: '', mode: 'none', file: null, link: '', active: true };
}

export type NewsFormErrors = Partial<Record<'title' | 'file' | 'link', string>>;

/** The same rules as the backend (CreateNewsHandler), so the user sees them before saving. */
export function validateNewsForm(form: NewsForm): NewsFormErrors {
  const errors: NewsFormErrors = {};
  const title = form.title.trim();
  if (!title) errors.title = 'Enter the title.';
  else if (title.length > MAX_NEWS_TITLE) errors.title = `The title can be at most ${MAX_NEWS_TITLE} characters.`;
  if (form.mode === 'pdf') {
    if (!form.file) errors.file = 'Choose the PDF file.';
    else if (!/\.pdf$/i.test(form.file.name)) errors.file = 'Only a PDF file can be attached.';
    else if (form.file.size > MAX_NEWS_PDF_MB * 1024 * 1024) errors.file = `The PDF can be at most ${MAX_NEWS_PDF_MB} MB.`;
  }
  if (form.mode === 'url') {
    const link = form.link.trim();
    if (!link) errors.link = 'Enter the link.';
    else if (!isHttpLink(link)) errors.link = 'Enter a full address starting with http:// or https://.';
  }
  return errors;
}

export function isHttpLink(value: string): boolean {
  try {
    const url = new URL(value);
    return (url.protocol === 'https:' || url.protocol === 'http:') && !!url.hostname;
  } catch {
    return false;
  }
}

/** The multipart body of POST /api/news: only the attachment the user chose is sent. */
export function toNewsFormData(form: NewsForm): FormData {
  const body = new FormData();
  body.append('Title', form.title.trim());
  if (form.content.trim()) body.append('Content', form.content.trim());
  body.append('Status', String(form.active));
  if (form.mode === 'pdf' && form.file) body.append('Attachment', form.file, form.file.name);
  if (form.mode === 'url' && form.link.trim()) body.append('AttachmentLink', form.link.trim());
  return body;
}

/** "1.25 MB" for the chosen file. */
export function fileSizeText(bytes: number): string {
  return bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(2)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}
