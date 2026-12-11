import { describe, expect, it } from 'vitest';
import {
  AdminNewsDto,
  emptyNewsForm,
  fileSizeText,
  filterNewsRows,
  isHttpLink,
  newsRowsFrom,
  toNewsFormData,
  validateNewsForm
} from './news-admin.util';

const dto = (extra: Partial<AdminNewsDto>): AdminNewsDto => ({
  id: 1,
  title: 'Notice 1',
  content: null,
  attachmentUrl: null,
  attachmentType: null,
  createdAt: '2026-12-01T05:00:00',
  status: true,
  ...extra
});

const pdf = (name = 'notice.pdf', size = 1000) => new File([new Uint8Array(size)], name, { type: 'application/pdf' });

describe('newsRowsFrom', () => {
  it('reads stored PDFs, links and the status, newest first', () => {
    const rows = newsRowsFrom({
      items: [
        dto({ id: 1, createdAt: '2026-11-01T00:00:00', attachmentUrl: 'https://example.org/n', attachmentType: 'url' }),
        dto({
          id: 2,
          title: 'Final Empanelment Order: Scheme 1 (RSLDC/EOI/1)',
          createdAt: '2026-12-01T00:00:00',
          attachmentUrl: '/api/media/news/12_2026/a.pdf?token=t',
          attachmentType: 'pdf',
          status: false
        })
      ],
      totalCount: 2
    });
    expect(rows.map(r => r.id)).toEqual([2, 1]);
    expect(rows[0]).toMatchObject({ sNo: 1, active: false, isResultOrder: true, attachment: { kind: 'pdf', href: '/media/news/12_2026/a.pdf?token=t' } });
    expect(rows[1]).toMatchObject({ sNo: 2, active: true, isResultOrder: false, attachment: { kind: 'url', href: 'https://example.org/n' } });
  });

  it('filters by text and status', () => {
    const rows = newsRowsFrom([dto({ id: 1, title: 'Skill Rath' }), dto({ id: 2, title: 'Job Fair', status: false })]);
    expect(filterNewsRows(rows, 'rath', 'all').map(r => r.id)).toEqual([1]);
    expect(filterNewsRows(rows, '', 'inactive').map(r => r.id)).toEqual([2]);
    expect(filterNewsRows(rows, '', 'active').map(r => r.id)).toEqual([1]);
  });
});

describe('validateNewsForm', () => {
  it('needs a title', () => {
    expect(validateNewsForm(emptyNewsForm()).title).toBeTruthy();
    expect(validateNewsForm({ ...emptyNewsForm(), title: 'x'.repeat(301) }).title).toContain('300');
    expect(validateNewsForm({ ...emptyNewsForm(), title: 'Notice' })).toEqual({});
  });

  it('checks the PDF: chosen, a .pdf, at most 5 MB', () => {
    const base = { ...emptyNewsForm(), title: 'Notice', mode: 'pdf' as const };
    expect(validateNewsForm(base).file).toBeTruthy();
    expect(validateNewsForm({ ...base, file: pdf('photo.jpg') }).file).toContain('PDF');
    expect(validateNewsForm({ ...base, file: pdf('big.pdf', 5 * 1024 * 1024 + 1) }).file).toContain('5 MB');
    expect(validateNewsForm({ ...base, file: pdf() })).toEqual({});
  });

  it('checks the link is a full http(s) address', () => {
    const base = { ...emptyNewsForm(), title: 'Notice', mode: 'url' as const };
    expect(validateNewsForm(base).link).toBeTruthy();
    expect(validateNewsForm({ ...base, link: 'javascript:alert(1)' }).link).toBeTruthy();
    expect(validateNewsForm({ ...base, link: 'www.example.org' }).link).toBeTruthy();
    expect(validateNewsForm({ ...base, link: 'https://example.org/notice' })).toEqual({});
    expect(isHttpLink('http://example.org')).toBe(true);
  });
});

describe('toNewsFormData', () => {
  it('sends only the chosen attachment', () => {
    const file = pdf();
    const withPdf = toNewsFormData({ ...emptyNewsForm(), title: ' Notice ', mode: 'pdf', file, link: 'https://example.org' });
    expect(withPdf.get('Title')).toBe('Notice');
    expect(withPdf.get('Status')).toBe('true');
    expect(withPdf.get('Attachment')).toBeInstanceOf(File);
    expect(withPdf.has('AttachmentLink')).toBe(false);
    expect(withPdf.has('Content')).toBe(false);

    const withLink = toNewsFormData({ ...emptyNewsForm(), title: 'Notice', content: 'Body', mode: 'url', file, link: ' https://example.org ', active: false });
    expect(withLink.get('AttachmentLink')).toBe('https://example.org');
    expect(withLink.has('Attachment')).toBe(false);
    expect(withLink.get('Content')).toBe('Body');
    expect(withLink.get('Status')).toBe('false');
  });
});

describe('fileSizeText', () => {
  it('shows KB below a megabyte', () => {
    expect(fileSizeText(2048)).toBe('2 KB');
    expect(fileSizeText(1.5 * 1024 * 1024)).toBe('1.50 MB');
  });
});
