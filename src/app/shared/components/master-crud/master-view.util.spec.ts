import { detailBulletList, fileNameOf, formatDetailValue, humanizeKey, isMasterFieldEdited, objectDisplayName, recordFileUrls, recordFormValues, snapshotFormValues } from './master-view.util';
import type { MasterFieldConfig } from './master-crud.types';

describe('recordFormValues', () => {
  it('reads the ids of a multiselect from the linked { id, name } list', () => {
    const multi: MasterFieldConfig[] = [
      { key: 'schemeCategoryIds', label: 'Scheme Category', type: 'multiselect' },
      { key: 'annexureIds', label: 'Annexures', type: 'multiselect' }
    ];
    const record = { schemeCategories: [{ id: 9, name: 'CSR Funded' }, { id: 13, name: 'Rajvik' }], annexures: [{ id: 21, name: 'A-1' }] };
    expect(recordFormValues(multi, {}, record)).toEqual({ schemeCategoryIds: ['9', '13'], annexureIds: ['21'] });
  });
  const fields: MasterFieldConfig[] = [
    { key: 'title', label: 'Title', type: 'text' },
    { key: 'content', label: 'Content', type: 'textarea' },
    { key: 'status', label: 'Status', type: 'boolean' },
    { key: 'attachment', label: 'Attachment', type: 'file' },
    { key: 'attachmentLink', label: 'Attachment Link', type: 'url' }
  ];

  it('fills the backend form with the record, defaults for the rest', () => {
    const record = { id: '9', title: 'Notice 1', content: null, status: 'Inactive', attachmentUrl: '/api/media/x.pdf' };
    expect(recordFormValues(fields, { status: true }, record)).toEqual({
      title: 'Notice 1',
      content: '',
      status: false,
      attachment: null,
      attachmentLink: ''
    });
  });

  it('puts a stored link into the link field and a stored file into the file field', () => {
    const fileField: MasterFieldConfig = { key: 'attachment', label: 'Attachment', type: 'file', allowedExtensions: ['.pdf'] };
    const link = { attachmentUrl: 'https://x.org/n', attachmentType: 'url' };
    const pdf = { attachmentUrl: '/api/media/news/seed/eoi_2026.pdf?token=abc', attachmentType: 'pdf' };

    expect(recordFormValues(fields, {}, link)['attachmentLink']).toBe('https://x.org/n');
    expect(recordFileUrls([fileField], link)).toEqual({});

    expect(recordFormValues(fields, {}, pdf)['attachmentLink']).toBe('');
    expect(recordFileUrls([fileField], pdf)).toEqual({ attachment: pdf.attachmentUrl });
    expect(fileNameOf(pdf.attachmentUrl)).toBe('eoi_2026.pdf');

    // Without a type: the address decides.
    expect(recordFileUrls([fileField], { attachmentUrl: '/files/a.PDF' })).toEqual({ attachment: '/files/a.PDF' });
    expect(recordFileUrls([fileField], { attachmentUrl: 'https://x.org/page' })).toEqual({});
  });

  it('reads raw booleans and matches keys case-insensitively', () => {
    expect(recordFormValues(fields, {}, { Title: 'A', status: true })['title']).toBe('A');
    expect(recordFormValues(fields, {}, { status: true })['status']).toBe(true);
  });
});

describe('master-view.util', () => {
  it('turns keys into labels', () => {
    expect(humanizeKey('attachmentUrl')).toBe('Attachment Url');
    expect(humanizeKey('created_at')).toBe('Created At');
  });

  it('formats empty, boolean, list and date values', () => {
    expect(formatDetailValue(null)).toBe('-');
    expect(formatDetailValue('')).toBe('-');
    expect(formatDetailValue(true)).toBe('Yes');
    expect(formatDetailValue(['a', 'b'])).toBe('a, b');
    expect(formatDetailValue('2026-11-27')).toBe('27/11/2026');
    expect(formatDetailValue('2026-11-27T10:41:47.860769')).toContain('27/11/2026');
    expect(formatDetailValue('pdf')).toBe('pdf');
  });

  it('tracks edited field values accurately across field types', () => {
    const textField: MasterFieldConfig = { key: 'tableName', label: 'Table Name', type: 'text' };
    const selectField: MasterFieldConfig = { key: 'tableCategoryId', label: 'Table Category', type: 'select' };
    const boolField: MasterFieldConfig = { key: 'active', label: 'Active', type: 'boolean' };

    const snap = snapshotFormValues({ tableName: 'Users', tableCategoryId: '2', active: true, tags: ['a'] });
    (snap['tags'] as string[]).push('b');
    expect(isMasterFieldEdited(textField, 'Users', snap['tableName'])).toBe(false);
    expect(isMasterFieldEdited(textField, 'Users Updated', snap['tableName'])).toBe(true);
    expect(isMasterFieldEdited(selectField, '2', snap['tableCategoryId'])).toBe(false);
    expect(isMasterFieldEdited(selectField, '3', snap['tableCategoryId'])).toBe(true);
    expect(isMasterFieldEdited(boolField, false, snap['active'])).toBe(true);
  });

  it('extracts bullet items for scheme arrays and comma-separated scheme strings', () => {
    expect(detailBulletList('schemes', ['Scheme A', 'Scheme B'])).toEqual(['Scheme A', 'Scheme B']);
    expect(detailBulletList('schemes', 'Scheme A, Scheme B, Test')).toEqual(['Scheme A', 'Scheme B', 'Test']);
    expect(detailBulletList('schemes', [{ schemeName: 'Scheme 1' }, { name: 'Scheme 2' }])).toEqual(['Scheme 1', 'Scheme 2']);
    expect(detailBulletList('schemes', [])).toBeNull();
    expect(detailBulletList('description', 'One, two')).toBeNull();
  });

  it('shows objects in a list by their name, never as [object Object]', () => {
    const tables = [{ id: 2, tableName: 'Roles', sortOrder: 0 }, { id: 93, tableName: 'RolePermissions', sortOrder: 1 }];
    expect(detailBulletList('tables', tables)).toEqual(['Roles', 'RolePermissions']);
    expect(formatDetailValue(tables)).toBe('Roles, RolePermissions');
    expect(formatDetailValue([{ code: 'PRC-1' }, { id: 7 }])).toBe('PRC-1, 7');
    expect(formatDetailValue({ processName: 'Apply for EOI' })).toBe('Apply for EOI');
    expect(objectDisplayName({ schemeName: 'Scheme 1', name: 'other' })).toBe('Scheme 1');
    expect(formatDetailValue([{}])).toBe('-');
  });
});
