import { describe, expect, it } from 'vitest';
import { attachmentPathOf, newsDate, newsLang, publicNewsFrom, toPublicNews } from './public-news.util';

describe('public-news.util', () => {
  it('strips the API base from the media link so the HTTP layer can add it', () => {
    expect(attachmentPathOf('/api/media/news/12_2026/x.pdf?token=t')).toBe('/media/news/12_2026/x.pdf?token=t');
    expect(attachmentPathOf('api/media/news/x.pdf')).toBe('/media/news/x.pdf');
    expect(attachmentPathOf(null)).toBeNull();
    expect(attachmentPathOf('  ')).toBeNull();
  });

  it('formats the date and detects Hindi', () => {
    expect(newsDate('2026-12-01T06:30:00')).toMatch(/^\d{2} (Nov|Dec), 2026$/);
    expect(newsDate('not a date')).toBe('');
    expect(newsLang('राज्य कौशल')).toBe('hi');
    expect(newsLang('Final Empanelment Order')).toBe('en');
  });

  it('maps a published result order with its PDF', () => {
    const item = toPublicNews({
      id: 1001,
      title: 'Final Rejection Order: Scheme 1 (RSLDC/EOI/01)',
      content: 'Order No. REJ/1. 2 application(s).',
      attachmentUrl: '/api/media/news/12_2026/0123456789abcdef0123456789abcdef_Rejection-Order-R1.pdf?token=t',
      createdAt: '2026-12-01T06:30:00'
    });
    expect(item).toMatchObject({
      id: 'news-1001',
      isResultOrder: true,
      lang: 'en',
      fileName: 'Rejection-Order-R1.pdf',
      attachmentPath: '/media/news/12_2026/0123456789abcdef0123456789abcdef_Rejection-Order-R1.pdf?token=t'
    });
  });

  it('keeps active items newest first and ignores a bad answer', () => {
    const items = publicNewsFrom({
      items: [
        { id: 1, title: 'Older', content: null, attachmentUrl: null, createdAt: '2026-11-01T00:00:00' },
        { id: 2, title: 'Newer', content: null, attachmentUrl: null, createdAt: '2026-12-01T00:00:00' },
        { id: 3, title: 'Hidden', content: null, attachmentUrl: null, createdAt: '2026-12-02T00:00:00', status: false }
      ],
      totalCount: 3
    });
    expect(items.map(i => i.title)).toEqual(['Newer', 'Older']);
    expect(items[0].isResultOrder).toBe(false);
    expect(publicNewsFrom(null)).toEqual([]);
  });
});
