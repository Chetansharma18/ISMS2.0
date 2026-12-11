import { describe, expect, it } from 'vitest';
import {
  entityName,
  fieldLabel,
  isAttachmentKey,
  moduleAttachment,
  moduleCellText,
  moduleColumns,
  moduleDefaults,
  moduleRecordFields,
  moduleShape,
  toModuleBody,
  toModuleData,
  toModuleItem
} from './table-module.util';

describe('table-module.util (generic page of a permitted table)', () => {
  it('finds the list in a plain array or the usual envelopes', () => {
    expect(toModuleData([{ id: 1 }]).rows).toEqual([{ id: 1 }]);
    expect(toModuleData({ success: true, data: [{ id: 2 }] }).rows).toEqual([{ id: 2 }]);
    expect(toModuleData({ data: { items: [{ id: 3 }], totalCount: 1 } }).rows).toEqual([{ id: 3 }]);
    expect(toModuleData({ Items: [{ id: 4 }] }).rows).toEqual([{ id: 4 }]);
  });

  it('keeps a single object as a record without envelope fields or secrets', () => {
    const data = toModuleData({ success: true, message: 'ok', data: { version: '1.0', healthy: true, apiKey: 'x' } });
    expect(data.rows).toBeNull();
    expect(data.record).toEqual({ version: '1.0', healthy: true });
    expect(moduleRecordFields(data.record!)).toEqual([
      { label: 'Version', value: '1.0' },
      { label: 'Healthy', value: 'Yes' }
    ]);
  });

  it('builds columns from plain fields, id first, without nested objects or secrets', () => {
    const columns = moduleColumns([
      { title: 'Notice 1', id: 7, isActive: true, passwordHash: 'h', author: { name: 'Scheme OIC' }, tags: ['a', 'b'] }
    ]);
    expect(columns.map(c => c.key)).toEqual(['id', 'title', 'isActive', 'tags']);
    expect(columns.map(c => c.label)).toEqual(['ID', 'Title', 'Is Active', 'Tags']);
    expect(moduleColumns([{ a: 1, b: 2, c: 3 }], 2).length).toBe(2);
  });

  describe('masters table for a generic module', () => {
    const NEWS = [
      { id: 4, title: 'Notice 1', content: 'Long body', attachmentUrl: null, isPinned: false, sortOrder: 2, isActive: true, createdAt: '2026-11-19T07:36:00Z', author: { name: 'Scheme OIC' } },
      { id: 3, title: 'Notice 2', content: 'Body', attachmentUrl: '/files/a.pdf', isPinned: true, sortOrder: 1, isActive: false, createdAt: '2026-11-17T07:36:00Z' }
    ];

    it('learns the id, the Active flag, the editable fields and the columns from the records', () => {
      const shape = moduleShape(NEWS)!;
      expect(shape.idKey).toBe('id');
      expect(shape.activeKey).toBe('isActive');
      expect(shape.fields).toEqual([
        { key: 'title', label: 'Title', kind: 'text' },
        { key: 'content', label: 'Content', kind: 'textarea' },
        { key: 'attachmentUrl', label: 'Attachment Url', kind: 'text' },
        { key: 'isPinned', label: 'Is Pinned', kind: 'flag' },
        { key: 'sortOrder', label: 'Sort Order', kind: 'number' }
      ]);
      expect(shape.columns.map(c => c.key)).toEqual(['sNo', 'title', 'content', 'attachmentUrl', 'isPinned', 'sortOrder', 'status']);
    });

    it('gives no table without records or without an id', () => {
      expect(moduleShape([])).toBeNull();
      expect(moduleShape([{ name: 'a' }, { name: 'b' }])).toBeNull();
      expect(moduleShape([{ refundId: 1, amount: 5 }, { refundId: 2, amount: 6 }])?.idKey).toBe('refundId');
    });

    it('turns a record into a row and the form back into the request body', () => {
      const shape = moduleShape(NEWS)!;
      const row = toModuleItem(NEWS[1], 1, shape);
      expect(row).toMatchObject({ id: '3', sNo: 2, status: 'Inactive', isPinned: 'Yes', title: 'Notice 2' });

      const edited = toModuleBody(shape, { title: ' Notice 2b ', content: '', attachmentUrl: '/files/a.pdf', isPinned: 'No', sortOrder: '5' }, row);
      expect(edited).toMatchObject({ id: 3, title: 'Notice 2b', content: null, isPinned: false, sortOrder: 5, isActive: false, createdAt: NEWS[1].createdAt });

      // The Active switch sends the whole record with the flag changed.
      expect(toModuleBody(shape, { status: 'Active' }, row)).toMatchObject({ id: 3, title: 'Notice 2', isActive: true });

      const created = toModuleBody(shape, { ...moduleDefaults(shape), title: 'New' }, null);
      expect(created).toEqual({ title: 'New', content: null, attachmentUrl: null, isPinned: false, sortOrder: null, isActive: true });
    });

    it('reads a record with backend actions: no form field for them, and they are not sent back', () => {
      const actions = {
        view: { method: 'GET', url: '/api/news/12' },
        status: { method: 'PATCH', url: '/api/news/12/status' },
        delete: { method: 'DELETE', url: '/api/news/12' }
      };
      const rows = [{ id: 12, title: 'Notice 12', attachmentUrl: null, createdAt: '2026-12-07T10:41:47.86', status: true, attachmentType: null, actions }];
      const shape = moduleShape(rows)!;
      expect(shape.activeKey).toBe('status');
      expect(shape.fields.map(f => f.key)).not.toContain('actions');

      const row = toModuleItem(rows[0], 0, shape);
      expect(row['actions']).toEqual(actions);
      expect(toModuleBody(shape, { title: 'Notice 12b' }, row)).not.toHaveProperty('actions');
    });

    it('gives each row the list\'s templated actions filled in for it', () => {
      const response = {
        items: [{ id: 12, title: 'Notice 12', status: true }],
        page: 1, pageSize: 10, totalCount: 1, totalPages: 1, hasPreviousPage: false, hasNextPage: false,
        actions: {
          add: { method: 'POST', url: '/api/news' },
          status: { method: 'PATCH', url: '/api/news/{id}/status' },
          delete: { method: 'DELETE', url: '/api/news/{id}' }
        }
      };
      const data = toModuleData(response);
      const shape = moduleShape(data.rows!)!;
      const row = toModuleItem(data.rows![0], 0, shape, data.listActions);
      expect(row['actions']).toEqual({
        status: { method: 'PATCH', url: '/api/news/12/status' },
        delete: { method: 'DELETE', url: '/api/news/12' }
      });
      // Without list actions the row has no actions, and the table permissions apply.
      expect(toModuleItem(data.rows![0], 0, shape, null)['actions']).toBeUndefined();
    });

    it('reads the paging and the backend filters (GET /news?filter=true)', () => {
      const data = toModuleData({
        items: [{ id: 12, title: 'Notice 12', status: true }],
        page: 2, pageSize: 10, totalCount: 14, totalPages: 2, hasPreviousPage: true, hasNextPage: false,
        availableFilters: [
          { key: 'search', type: 'text', label: 'Search' },
          { key: 'status', type: 'boolean', label: 'Status', options: [{ label: 'Active', value: true }, { label: 'Inactive', value: false }] },
          { key: 'attachmentType', type: 'select', label: 'Attachment Type', options: ['pdf', 'link'] },
          { label: 'no key' }
        ]
      });
      expect(data.paging).toEqual({ page: 2, pageSize: 10, totalCount: 14 });
      expect(data.filters).toEqual([
        { key: 'search', label: 'Search', type: 'text', placeholder: 'Search search...' },
        { key: 'status', label: 'Status', type: 'select', choices: [{ value: 'true', label: 'Active' }, { value: 'false', label: 'Inactive' }] },
        { key: 'attachmentType', label: 'Attachment Type', type: 'select', choices: [{ value: 'pdf', label: 'pdf' }, { value: 'link', label: 'link' }] }
      ]);
    });

    it('has no paging or filters for a plain list', () => {
      const data = toModuleData([{ id: 1 }]);
      expect(data.paging).toBeNull();
      expect(data.filters).toBeNull();
      // Later pages are asked without filter=true: no filters, which keeps the ones already shown.
      expect(toModuleData({ items: [], page: 2, pageSize: 10, totalCount: 14 }).filters).toBeNull();
    });

    it('keeps the list-level actions of the response', () => {
      const create = { method: 'POST', url: '/api/news' };
      expect(toModuleData({ items: [{ id: 1 }], actions: { create } }).listActions).toEqual({ create });
      expect(toModuleData({ items: [{ id: 1 }] }).listActions).toBeNull();
    });

    it('names the entity in the singular', () => {
      expect(entityName('News')).toBe('News');
      expect(entityName('Payment Refunds')).toBe('Payment Refund');
      expect(entityName('Categories')).toBe('Category');
    });
  });

  it('formats cell values', () => {
    expect(moduleCellText(true)).toBe('Yes');
    expect(moduleCellText(null)).toBe('');
    expect(moduleCellText(['a', 'b'])).toBe('a, b');
    expect(moduleCellText({ x: 1 })).toBe('');
    expect(moduleCellText('2026-01-02')).toBe('2026-01-02');
    expect(moduleCellText('2026-01-02T10:00:00Z')).toContain('2026');
    expect(fieldLabel('createdAt')).toBe('Created At');
  });
});

describe('module attachments', () => {
  it('recognises attachment fields', () => {
    expect(isAttachmentKey('attachmentUrl')).toBe(true);
    expect(isAttachmentKey('documentPath')).toBe(true);
    expect(isAttachmentKey('apiEndpoint')).toBe(false);
    expect(isAttachmentKey('title')).toBe(false);
  });

  it('reads a stored PDF as an API path and an external address as a link', () => {
    expect(moduleAttachment('/api/media/news/12_2026/a.pdf?token=t', 'pdf')).toEqual({ kind: 'pdf', href: '/media/news/12_2026/a.pdf?token=t' });
    expect(moduleAttachment('https://example.org/notice', 'url')).toEqual({ kind: 'url', href: 'https://example.org/notice' });
    expect(moduleAttachment('https://example.org/notice')).toEqual({ kind: 'url', href: 'https://example.org/notice' });
    expect(moduleAttachment('/api/media/news/a.pdf?token=t')).toEqual({ kind: 'pdf', href: '/media/news/a.pdf?token=t' });
  });

  it('never fetches a PDF from another host and ignores empty values', () => {
    expect(moduleAttachment('https://evil.example/api/media/x.pdf', 'pdf')).toBeNull();
    expect(moduleAttachment('/files/a.pdf', 'url')).toBeNull();
    expect(moduleAttachment(null)).toBeNull();
    expect(moduleAttachment('  ')).toBeNull();
  });
});
