import { toModuleFormBody, toModuleFormSchema } from './module-form.util';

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

describe('toModuleFormSchema backend dropdown choices', () => {
  it('preserves both value and label for any /form dropdown options and keeps numeric values on submit', () => {
    const raw = {
      fields: [
        { key: 'tableName', label: 'Table Name', type: 'text' },
        {
          key: 'categoryId',
          label: 'Category',
          type: 'select',
          options: [
            { label: 'Own1', value: 1 },
            { label: 'User Management', value: 2 }
          ]
        },
        {
          key: 'flag',
          label: 'Flag',
          type: 'select',
          options: ['Yes', 'No']
        }
      ]
    };
    const schema = toModuleFormSchema(raw)!;
    const categoryField = schema.fields.find(f => f.key === 'categoryId')!;
    const flagField = schema.fields.find(f => f.key === 'flag')!;

    expect(categoryField.choices).toEqual([
      { value: '1', label: 'Own1', prefix: '1' },
      { value: '2', label: 'User Management', prefix: '2' }
    ]);
    expect(flagField.choices).toBeUndefined();
    expect(flagField.options).toEqual(['Yes', 'No']);
    expect(toModuleFormBody(schema, { tableName: 'Users', categoryId: '2', flag: 'Yes' })).toEqual({
      tableName: 'Users',
      categoryId: 2,
      flag: 'Yes'
    });
  });
});

describe('toModuleFormSchema: Edit form with read-only fields', () => {
  // GET /api/roles/{id}/form: the name is read-only on Edit.
  const roleEditForm = {
    title: 'Edit Role',
    submitAction: { method: 'PUT', url: '/api/roles/3', contentType: 'application/json' },
    readOnlyFields: ['id', 'userCount'],
    fields: [
      { key: 'name', label: 'Role Name', type: 'text', required: true, readOnly: true, hint: 'The role name cannot be changed.' },
      { key: 'roleType', label: 'Role Type', type: 'select', required: true, readOnly: false, options: [{ label: 'Public', value: 'Public' }] },
      { key: 'description', label: 'Description', type: 'textarea', readOnly: false },
      { key: 'isActive', label: 'Status', type: 'boolean', readOnly: false, defaultValue: true }
    ],
    values: { name: 'User', roleType: 'Public', description: 'Default role', isActive: false }
  };

  it('leaves read-only fields out of an Add form', () => {
    expect(toModuleFormSchema(roleEditForm)!.fields.map(f => f.key)).toEqual(['roleType', 'description', 'isActive']);
  });

  it('keeps them as disabled fields on Edit, with the hint and the current values', () => {
    const schema = toModuleFormSchema(roleEditForm, { keepReadOnly: true })!;
    const name = schema.fields.find(f => f.key === 'name')!;
    expect(name.readOnly).toBe(true);
    expect(name.hint).toBe('The role name cannot be changed.');
    expect(schema.fields.find(f => f.key === 'roleType')!.readOnly).toBeUndefined();
    expect(schema.values).toEqual({ name: 'User', roleType: 'Public', description: 'Default role', isActive: false });
  });

  it('never sends a read-only field, even when its value was changed', () => {
    const schema = toModuleFormSchema(roleEditForm, { keepReadOnly: true })!;
    const body = toModuleFormBody(schema, { name: 'User1', roleType: 'Public', description: 'x', isActive: false });
    expect(body).toEqual({ roleType: 'Public', description: 'x', isActive: false });
  });
});
