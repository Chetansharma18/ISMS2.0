import { toModuleFormBody, toModuleFormSchema, withTableListCategoryDropdown } from './module-form.util';

const newsForm = {
  title: 'Add News',
  submitAction: { method: 'POST', url: '/api/news', contentType: 'multipart/form-data' },
  readOnlyFields: ['createdAt'],
  fields: [
    { key: 'title', label: 'Title', type: 'text', required: true, readOnly: false, minLength: 1, maxLength: 200, placeholder: 'Enter news title' },
    { key: 'content', label: 'Content', type: 'textarea', required: false, readOnly: false, maxLength: 5000 },
    { key: 'status', label: 'Status', type: 'boolean', required: false, readOnly: false, defaultValue: true },
    { key: 'attachment', label: 'Attachment File', type: 'file', required: false, readOnly: false, allowedExtensions: ['.pdf', 'PNG'], maxFileSizeMb: 10 },
    { key: 'attachmentLink', label: 'Attachment Link', type: 'url', required: false, readOnly: false, maxLength: 500 },
    { key: 'createdAt', label: 'Created', type: 'text' },
    { key: 'secret', type: 'text', readOnly: true }
  ]
};

describe('toModuleFormSchema', () => {
  it('reads the fields, rules, defaults and submit action', () => {
    const schema = toModuleFormSchema(newsForm)!;
    expect(schema.title).toBe('Add News');
    expect(schema.fields.map(f => f.key)).toEqual(['title', 'content', 'status', 'attachment', 'attachmentLink']);
    expect(schema.fields[0]).toMatchObject({ type: 'text', required: true, minLength: 1, maxLength: 200 });
    expect(schema.fields[2].type).toBe('boolean');
    expect(schema.fields[3]).toMatchObject({ type: 'file', allowedExtensions: ['.pdf', '.png'], maxFileSizeMb: 10 });
    expect(schema.fields[4].type).toBe('url');
    expect(schema.defaults).toEqual({ status: true });
    expect(schema.submitAction).toEqual({ method: 'POST', url: '/api/news' });
    expect(schema.multipart).toBe(true);
  });

  it('is null for a response without fields', () => {
    expect(toModuleFormSchema({ items: [] })).toBeNull();
    expect(toModuleFormSchema(null)).toBeNull();
  });
});

describe('toModuleFormBody', () => {
  it('sends the entered values as multipart, leaving blanks out', () => {
    const schema = toModuleFormSchema(newsForm)!;
    const file = new File(['%PDF'], 'notice.pdf', { type: 'application/pdf' });
    const fd = toModuleFormBody(schema, { title: ' Notice 1 ', content: '  ', status: false, attachment: file }) as FormData;
    expect(fd.get('title')).toBe('Notice 1');
    expect(fd.has('content')).toBe(false);
    expect(fd.get('status')).toBe('false');
    expect((fd.get('attachment') as File).name).toBe('notice.pdf');
    expect(fd.has('attachmentLink')).toBe(false);
  });

  it('sends JSON when the form is not multipart', () => {
    const schema = toModuleFormSchema({ fields: [{ key: 'name', type: 'text' }] })!;
    expect(toModuleFormBody(schema, { name: ' A ', other: 1 })).toEqual({ name: 'A' });
  });
});

describe('withTableListCategoryDropdown', () => {
  it('enables search and shows both value and label for tableCategoryId only', () => {
    const raw = {
      fields: [
        { key: 'tableName', label: 'Table Name', type: 'text' },
        {
          key: 'tableCategoryId',
          label: 'Table Category',
          type: 'select',
          options: [
            { label: 'Own', value: 1 },
            { label: 'User Management', value: 2 }
          ]
        }
      ]
    };
    const schema = withTableListCategoryDropdown(toModuleFormSchema(raw)!, raw);
    const nameField = schema.fields.find(f => f.key === 'tableName')!;
    const categoryField = schema.fields.find(f => f.key === 'tableCategoryId')!;
    expect(nameField.searchable).toBeUndefined();
    expect(categoryField.searchable).toBe(true);
    expect(categoryField.choices).toEqual([
      { value: '1', label: 'Own', prefix: '1' },
      { value: '2', label: 'User Management', prefix: '2' }
    ]);
  });
});
